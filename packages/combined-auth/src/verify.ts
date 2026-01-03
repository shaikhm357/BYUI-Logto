import { Api } from '@logto/experience-sample-shared';
import { applyBranding, clearError, handleApiError, setSubmitLoading } from '@logto/experience-sample-shared/utils';
import { InteractionEvent } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

const defaultResendCodeTimeout = 60;
const api = new Api({ baseUrl: window.location.origin });

type FlowStep = 'otp' | 'password';

// Helper to extract error code from API response
const getErrorCode = (error: unknown): string | null => {
  if (
    error &&
    typeof error === 'object' &&
    'error' in error &&
    error.error &&
    typeof error.error === 'object' &&
    'code' in error.error
  ) {
    return error.error.code as string;
  }
  return null;
};

window.addEventListener('load', () => {
  // Apply branding from Logto config
  void applyBranding();

  const form = document.querySelector('form');
  const resendButton = document.getElementById('resend-button') as HTMLButtonElement | null;
  const emailDisplay = document.getElementById('email-display');
  const otpStep = document.getElementById('otp-step');
  const passwordStep = document.getElementById('password-step');
  const submitText = document.getElementById('submit-text');

  // Get email and verificationId from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const email = urlParams.get('email');
  let verificationId = urlParams.get('verificationId') ?? '';

  let currentStep: FlowStep = 'otp';
  let needsRegistration = false;

  if (!email) {
    window.location.replace('./index.html');
    return;
  }

  if (emailDisplay) {
    emailDisplay.textContent = email;
  }

  // UI update functions
  const showPasswordStep = () => {
    currentStep = 'password';
    otpStep?.classList.add('hidden');
    passwordStep?.classList.remove('hidden');
    resendButton?.classList.add('hidden');
    if (submitText) submitText.textContent = 'Create account';
  };

  // Resend code functionality
  let resendTimeout: number | undefined;

  const startResendCountdown = () => {
    if (!resendButton) return;

    resendButton.setAttribute('disabled', 'disabled');
    let remainingSeconds = defaultResendCodeTimeout;

    const updateButton = () => {
      resendButton.innerHTML = `<span>Resend code (${remainingSeconds}s)</span>`;
    };

    updateButton();
    remainingSeconds--;

    resendTimeout = window.setInterval(() => {
      if (remainingSeconds > 0) {
        updateButton();
        remainingSeconds--;
      } else {
        window.clearInterval(resendTimeout);
        resendButton.innerHTML = '<span>Resend code</span>';
        resendButton.removeAttribute('disabled');
      }
    }, 1000);
  };

  startResendCountdown();

  resendButton?.addEventListener('click', async (event) => {
    event.preventDefault();
    clearError();

    try {
      // Re-initialize and send new code
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.SignIn });

      const { verificationId: newId } = await api.experience.createAndSendVerificationCode({
        identifier: { type: 'email', value: email },
        interactionEvent: InteractionEvent.SignIn,
      });

      verificationId = newId;

      // Update URL
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set('verificationId', verificationId);
      window.history.replaceState({}, '', newUrl.toString());

      startResendCountdown();
    } catch (error) {
      await handleApiError(error);
    }
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSubmitLoading(true);
    clearError();

    try {
      const formData = new FormData(form);

      if (currentStep === 'otp') {
        // Step 1: Verify the OTP code
        const verificationCode = formData.get('verification-code')?.toString();

        if (!verificationCode) {
          throw new Error('Verification code is required.');
        }

        if (!verificationId) {
          throw new Error('Verification ID is missing. Please request a new code.');
        }

        // Verify the code
        await api.experience.verifyVerificationCodeVerification({
          identifier: { type: 'email', value: email },
          verificationId,
          code: verificationCode,
        });

        // Step 2: Try to identify user (sign-in flow)
        try {
          await api.experience.identifyUser({ verificationId });
        } catch (identifyError) {
          const errorCode = getErrorCode(identifyError);

          if (errorCode === 'user.user_not_exist') {
            // User doesn't exist - need to register
            // Switch to Register interaction (preserves verification records per docs)
            await api.experience.updateInteractionEvent({
              interactionEvent: InteractionEvent.Register,
            });

            needsRegistration = true;
            showPasswordStep();
            setSubmitLoading(false);
            return;
          }
          throw identifyError;
        }

        // Step 3: User exists - try to submit
        try {
          const { redirectTo } = await api.experience.submitInteraction();
          window.location.replace(redirectTo);
          return;
        } catch (submitError) {
          const errorCode = getErrorCode(submitError);

          if (errorCode === 'user.missing_profile') {
            // User exists but needs to set password
            showPasswordStep();
            setSubmitLoading(false);
            return;
          }
          throw submitError;
        }
      } else if (currentStep === 'password') {
        // Password step - complete registration or add missing profile
        const password = formData.get('password')?.toString();
        const confirmPassword = formData.get('confirm-password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        if (needsRegistration) {
          // For registration, we need to add profile data before identification
          // The verification record contains the verified email, so we pass verificationId
          // to identifyUser to pull that verified email into the user profile

          // Add password to profile first
          await api.experience.addUserProfile({ type: 'password', value: password });

          // Identify user with verificationId to create account with verified email
          // Per docs: "If verificationId provided, profile updates from verification record first"
          await api.experience.identifyUser({ verificationId });
        } else {
          // For existing users (missing_profile case), just add password
          // User was already identified in the OTP step
          await api.experience.addUserProfile({ type: 'password', value: password });
        }

        // Submit the interaction
        const { redirectTo } = await api.experience.submitInteraction();
        window.location.replace(redirectTo);
      }
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });
});

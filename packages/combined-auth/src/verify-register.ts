/**
 * Verification page for REGISTRATION flow
 *
 * API Sequence (matching default Logto sign-up flow):
 * 1. initInteraction({ interactionEvent: 'Register' }) - done in sign-up page
 * 2. createAndSendVerificationCode({ interactionEvent: 'Register' }) - done in sign-up page
 * 3. verifyVerificationCodeVerification() - this page, OTP step
 * 4. addUserProfile({ type: 'password' }) - this page, password step
 * 5. identifyUser({ verificationId }) - this page, creates the user
 * 6. submitInteraction() - this page, completes registration
 */

import { Api } from '@logto/experience-sample-shared';
import { applyBranding, clearError, handleApiError, setSubmitLoading } from '@logto/experience-sample-shared/utils';
import { InteractionEvent } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

const defaultResendCodeTimeout = 60;
const api = new Api({ baseUrl: window.location.origin });

type FlowStep = 'otp' | 'password';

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

  if (!email) {
    window.location.replace('./sign-up.html');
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
      // Re-initialize Register interaction and send new code
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.Register });

      const { verificationId: newId } = await api.experience.createAndSendVerificationCode({
        identifier: { type: 'email', value: email },
        interactionEvent: InteractionEvent.Register,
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
        // Step 3: Verify the OTP code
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

        // Explicitly ensure we're in Register mode after verification
        // This is a safety check in case the session was reset
        try {
          await api.experience.updateInteractionEvent({
            interactionEvent: InteractionEvent.Register,
          });
          console.log('Interaction event confirmed as Register');
        } catch (e) {
          console.log('updateInteractionEvent response:', e);
        }

        // OTP verified successfully - show password form
        // Store the code for potential re-verification
        form.dataset.verificationCode = verificationCode;
        showPasswordStep();
        setSubmitLoading(false);

      } else if (currentStep === 'password') {
        // Step 4 & 5 & 6: Add password, identify user (creates account), submit
        const password = formData.get('password')?.toString();
        const confirmPassword = formData.get('confirm-password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        // Ensure we're still in Register mode
        console.log('=== Password Step Debug ===');
        console.log('Email:', email);
        console.log('VerificationId:', verificationId);

        try {
          await api.experience.updateInteractionEvent({
            interactionEvent: InteractionEvent.Register,
          });
          console.log('Confirmed Register mode before addUserProfile');
        } catch (e) {
          console.log('updateInteractionEvent in password step:', e);
        }

        // Step 4: Add password to profile
        console.log('Calling addUserProfile...');
        await api.experience.addUserProfile({ type: 'password', value: password });
        console.log('addUserProfile succeeded');

        // Step 5: Identify user - this CREATES the new user account
        console.log('Calling identifyUser with verificationId:', verificationId);
        await api.experience.identifyUser({ verificationId });
        console.log('identifyUser succeeded');

        // Step 6: Submit the interaction
        console.log('Calling submitInteraction...');
        const { redirectTo } = await api.experience.submitInteraction();
        console.log('submitInteraction succeeded, redirecting to:', redirectTo);
        window.location.replace(redirectTo);
      }
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });
});

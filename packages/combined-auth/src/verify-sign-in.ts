import { Api } from '@logto/experience-sample-shared';
import { applyBranding, clearError, handleApiError, setSubmitLoading } from '@logto/experience-sample-shared/utils';
import { InteractionEvent } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

const defaultResendCodeTimeout = 60;
const api = new Api({ baseUrl: window.location.origin });

window.addEventListener('load', () => {
  // Apply branding from Logto config
  void applyBranding();

  const form = document.querySelector('form');
  const resendButton = document.querySelector('.resend-button') as HTMLButtonElement | null;
  const emailDisplay = document.getElementById('email-display');

  // Get email and verificationId from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const email = urlParams.get('email');
  let verificationId = urlParams.get('verificationId') ?? '';

  if (!email) {
    // Redirect back to sign-in if no email provided
    window.location.replace('./index.html');
    return;
  }

  // Display the email
  if (emailDisplay) {
    emailDisplay.textContent = email;
  }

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

  // Start countdown on page load (code was just sent)
  startResendCountdown();

  resendButton?.addEventListener('click', async (event) => {
    event.preventDefault();
    clearError();

    try {
      // Re-initialize interaction and send new code
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.SignIn });

      const { verificationId: newId } = await api.experience.createAndSendVerificationCode({
        identifier: { type: 'email', value: email },
        interactionEvent: InteractionEvent.SignIn,
      });

      verificationId = newId;

      // Update URL with new verificationId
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
      const verificationCode = formData.get('verification-code')?.toString();

      if (!verificationCode) {
        throw new Error('Verification code is required.');
      }

      if (!verificationId) {
        throw new Error('Verification ID is missing. Please request a new code.');
      }

      /**
       * Step 1: Verify the verification code
       */
      await api.experience.verifyVerificationCodeVerification({
        identifier: { type: 'email', value: email },
        verificationId,
        code: verificationCode,
      });

      /**
       * Step 2: Identify the user
       * This will throw an error if the user doesn't exist
       */
      await api.experience.identifyUser({ verificationId });

      /**
       * Step 3: Submit the interaction and redirect
       * If missing profile fields are required, handle them
       */
      try {
        const { redirectTo } = await api.experience.submitInteraction();
        window.location.replace(redirectTo);
      } catch (submitError: unknown) {
        // Check if we need to fill in missing profile fields
        if (
          submitError &&
          typeof submitError === 'object' &&
          'error' in submitError &&
          submitError.error &&
          typeof submitError.error === 'object' &&
          'code' in submitError.error &&
          submitError.error.code === 'user.missing_profile'
        ) {
          // Redirect to complete profile page
          const missingProfileUrl = new URL('./complete-profile.html', window.location.href);
          missingProfileUrl.searchParams.set('email', email);
          missingProfileUrl.searchParams.set('flow', 'sign-in');
          const errorData = submitError.error as { data?: { missingProfile?: string[] } };
          if (errorData.data?.missingProfile) {
            missingProfileUrl.searchParams.set('missing', errorData.data.missingProfile.join(','));
          }
          window.location.replace(missingProfileUrl.toString());
          return;
        }
        throw submitError;
      }
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });
});

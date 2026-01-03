import { Api } from '@logto/experience-sample-shared';
import {
  applyBranding,
  clearError,
  handleApiError,
  setSubmitLoading,
  normalizePhoneNumber,
  isValidPhoneNumber,
} from '@logto/experience-sample-shared/utils';
import { InteractionEvent } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

type FlowStep = 'identifier' | 'otp' | 'password' | 'success';

const defaultResendCodeTimeout = 60;
const api = new Api({ baseUrl: window.location.origin });

// Helper functions for identifier detection
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isPhone = (value: string) => isValidPhoneNumber(normalizePhoneNumber(value));

window.addEventListener('load', () => {
  // Apply branding from Logto config
  void applyBranding();

  const form = document.querySelector('form');
  const backButton = document.getElementById('back-button') as HTMLButtonElement | null;
  const resendButton = document.querySelector('.resend-button') as HTMLButtonElement | null;
  const identifierDisplay = document.getElementById('identifier-display');
  const submitText = document.getElementById('submit-text');
  const formSubtitle = document.getElementById('form-subtitle');

  // Step elements
  const identifierStep = document.getElementById('identifier-step');
  const otpStep = document.getElementById('otp-step');
  const passwordStep = document.getElementById('password-step');
  const successStep = document.getElementById('success-step');
  const submitButton = document.querySelector('.submit-button') as HTMLButtonElement | null;

  // State variables
  let currentStep: FlowStep = 'identifier';
  let userIdentifier = '';
  let identifierType: 'email' | 'phone' = 'email';
  let verificationId = '';
  let resendTimeout: number | undefined;

  // Helper to get identifier object for API calls
  const getIdentifierObject = () => ({
    type: identifierType,
    value: identifierType === 'phone' ? normalizePhoneNumber(userIdentifier) : userIdentifier,
  });

  // Step visibility management
  const hideAllSteps = () => {
    identifierStep?.classList.add('hidden');
    otpStep?.classList.add('hidden');
    passwordStep?.classList.add('hidden');
    successStep?.classList.add('hidden');
  };

  const showStep = (step: FlowStep) => {
    hideAllSteps();
    currentStep = step;

    switch (step) {
      case 'identifier':
        identifierStep?.classList.remove('hidden');
        backButton?.classList.add('hidden');
        resendButton?.classList.add('hidden');
        if (submitText) submitText.textContent = 'Send Code';
        if (formSubtitle) formSubtitle.textContent = 'Enter your email or phone number to reset your password';
        break;

      case 'otp':
        otpStep?.classList.remove('hidden');
        backButton?.classList.remove('hidden');
        resendButton?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Verify';
        if (formSubtitle) formSubtitle.textContent = 'Enter the verification code';
        if (identifierDisplay) {
          identifierDisplay.textContent = identifierType === 'phone'
            ? `+${normalizePhoneNumber(userIdentifier)}`
            : userIdentifier;
        }
        break;

      case 'password':
        passwordStep?.classList.remove('hidden');
        backButton?.classList.add('hidden');
        resendButton?.classList.add('hidden');
        if (submitText) submitText.textContent = 'Reset Password';
        if (formSubtitle) formSubtitle.textContent = 'Create a new password for your account';
        break;

      case 'success':
        successStep?.classList.remove('hidden');
        backButton?.classList.add('hidden');
        resendButton?.classList.add('hidden');
        submitButton?.classList.add('hidden');
        if (formSubtitle) formSubtitle.textContent = '';
        break;
    }
  };

  // Resend countdown functionality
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

  // Back button handler
  backButton?.addEventListener('click', (event) => {
    event.preventDefault();
    clearError();

    if (currentStep === 'otp') {
      // Clear verification state and go back to identifier
      verificationId = '';
      if (resendTimeout) {
        window.clearInterval(resendTimeout);
      }
      showStep('identifier');
    }
  });

  // Resend code handler
  resendButton?.addEventListener('click', async (event) => {
    event.preventDefault();
    clearError();

    try {
      // Re-initialize interaction and send new code
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.ForgotPassword });

      const { verificationId: newId } = await api.experience.createAndSendVerificationCode({
        identifier: getIdentifierObject(),
        interactionEvent: InteractionEvent.ForgotPassword,
      });

      verificationId = newId;
      startResendCountdown();
    } catch (error) {
      await handleApiError(error);
    }
  });

  // Form submission handler
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSubmitLoading(true);
    clearError();

    try {
      const formData = new FormData(form);

      if (currentStep === 'identifier') {
        // Step 1: Validate and send verification code
        const identifier = formData.get('identifier')?.toString()?.trim();

        if (!identifier) {
          throw new Error('Please enter your email or phone number.');
        }

        // Detect identifier type
        if (isEmail(identifier)) {
          identifierType = 'email';
          userIdentifier = identifier;
        } else if (isPhone(identifier)) {
          identifierType = 'phone';
          userIdentifier = identifier;
        } else {
          throw new Error('Please enter a valid email address or phone number.');
        }

        // Initialize forgot password interaction
        await api.experience.initInteraction({ interactionEvent: InteractionEvent.ForgotPassword });

        // Send verification code
        const { verificationId: newId } = await api.experience.createAndSendVerificationCode({
          identifier: getIdentifierObject(),
          interactionEvent: InteractionEvent.ForgotPassword,
        });

        verificationId = newId;
        showStep('otp');
        startResendCountdown();
      } else if (currentStep === 'otp') {
        // Step 2: Verify code and identify user
        const code = formData.get('verification-code')?.toString()?.trim();

        if (!code) {
          throw new Error('Please enter the verification code.');
        }

        if (!verificationId) {
          throw new Error('Verification session expired. Please request a new code.');
        }

        // Verify the code
        const { verificationId: verifiedId } = await api.experience.verifyVerificationCodeVerification({
          identifier: getIdentifierObject(),
          verificationId,
          code,
        });

        verificationId = verifiedId;

        // Identify the user
        await api.experience.identifyUser({ verificationId });

        showStep('password');
      } else if (currentStep === 'password') {
        // Step 3: Reset password and submit
        const newPassword = formData.get('new-password')?.toString();
        const confirmPassword = formData.get('confirm-password')?.toString();

        if (!newPassword) {
          throw new Error('Please enter a new password.');
        }

        if (newPassword !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        // Reset the user's password
        await api.experience.resetUserPassword({ password: newPassword });

        // Submit the interaction
        await api.experience.submitInteraction();

        // Show success message
        showStep('success');
      }

      setSubmitLoading(false);
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });

  // Initialize on identifier step
  showStep('identifier');
});

import { Api } from '@logto/experience-sample-shared';
import {
  applyBranding,
  clearError,
  handleApiError,
  setSubmitLoading,
  normalizePhoneNumber,
  isValidPhoneNumber,
} from '@logto/experience-sample-shared/utils';
import {
  getSignInExperienceConfig,
  hasMultipleSignInIdentifiers,
  getSignInMethod,
  isPhoneSignUpEnabled,
  isEmailSignUpEnabled,
  type SignInExperienceConfig,
} from '@logto/experience-sample-shared/sign-in-experience';
import { InteractionEvent, SignInIdentifier as LogtoSignInIdentifier } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

const api = new Api({ baseUrl: window.location.origin });
const defaultResendCodeTimeout = 60;

type LoginStep = 'identifier' | 'method' | 'password' | 'otp' | 'new-user-password';
type IdentifierType = 'email' | 'phone';
type AuthMethod = 'password' | 'verification-code';

// Phone icon SVG
const phoneIconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
</svg>`;

// Email icon SVG (envelope)
const emailIconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
  <polyline points="22,6 12,13 2,6"/>
</svg>`;

window.addEventListener('load', async () => {
  // Apply branding from Logto config
  void applyBranding();

  // Fetch sign-in experience config
  let config: SignInExperienceConfig;
  try {
    config = await getSignInExperienceConfig();
  } catch (error) {
    console.error('Failed to fetch sign-in experience config:', error);
    config = {
      signInMode: 'SignInAndRegister',
      signUp: { identifiers: ['email'], password: true, verify: true },
      signIn: { methods: [{ identifier: 'email', password: true, verificationCode: true }] },
      socialConnectors: [],
      passwordPolicy: { length: { min: 8, max: 256 } },
      color: { primaryColor: '#5d34f2', darkPrimaryColor: '#5d34f2', isDarkModeEnabled: false },
      branding: {},
    };
  }

  // Form elements
  const form = document.querySelector('form');
  const formSubtitle = document.getElementById('form-subtitle');
  const submitText = document.getElementById('submit-text');
  const submitButton = document.querySelector('.submit-button') as HTMLButtonElement | null;
  const resendButton = document.getElementById('resend-button') as HTMLButtonElement | null;
  const backButton = document.getElementById('back-button');

  // Step containers
  const identifierStep = document.getElementById('identifier-step');
  const methodStep = document.getElementById('method-step');
  const passwordStep = document.getElementById('password-step');
  const otpStep = document.getElementById('otp-step');
  const newUserPasswordStep = document.getElementById('new-user-password-step');

  // Identifier elements
  const identifierLabel = document.getElementById('identifier-label');
  const identifierInput = document.getElementById('identifier-input') as HTMLInputElement | null;
  const inputIcon = document.getElementById('input-icon');
  const identifierDisplay = document.getElementById('identifier-display');

  // Method selection elements
  const methodPasswordBtn = document.getElementById('method-password');
  const methodOtpBtn = document.getElementById('method-otp');

  // Switch method elements
  const switchMethodSection = document.getElementById('switch-method-section');
  const switchMethodButton = document.getElementById('switch-method-button');
  const switchMethodText = document.getElementById('switch-method-text');
  const switchMethodIcon = document.getElementById('switch-method-icon');

  // Determine available identifiers from config
  const emailMethod = getSignInMethod(config, 'email');
  const phoneMethod = getSignInMethod(config, 'phone');
  const hasEmail = Boolean(emailMethod);
  const hasPhone = Boolean(phoneMethod);
  const hasMultipleIdentifiers = hasMultipleSignInIdentifiers(config);

  console.log('[Sign-in] Config - hasEmail:', hasEmail, 'hasPhone:', hasPhone, 'hasMultiple:', hasMultipleIdentifiers);

  // State
  let currentStep: LoginStep = 'identifier';
  let currentIdentifierType: IdentifierType = hasPhone ? 'phone' : 'email';
  let selectedAuthMethod: AuthMethod = 'password';
  let userIdentifier = '';
  let verificationId = '';
  let resendTimeout: number | undefined;

  // Check if both password and OTP are available for current identifier
  const hasPasswordAuth = (): boolean => {
    const method = currentIdentifierType === 'phone' ? phoneMethod : emailMethod;
    return Boolean(method?.password);
  };

  const hasOtpAuth = (): boolean => {
    const method = currentIdentifierType === 'phone' ? phoneMethod : emailMethod;
    return Boolean(method?.verificationCode);
  };

  // Update UI for identifier type
  const updateIdentifierUI = () => {
    const isPhone = currentIdentifierType === 'phone';

    // Update subtitle
    if (formSubtitle) {
      formSubtitle.textContent = isPhone
        ? 'Welcome back, enter your mobile number to login'
        : 'Welcome back, enter your email to login';
    }

    // Update label
    if (identifierLabel) {
      identifierLabel.textContent = isPhone ? 'Mobile Number' : 'Email';
    }

    // Update input
    if (identifierInput) {
      identifierInput.type = isPhone ? 'tel' : 'email';
      identifierInput.placeholder = isPhone ? '+91' : 'Enter your email';
      identifierInput.value = '';
    }

    // Update icon
    if (inputIcon) {
      inputIcon.innerHTML = isPhone ? phoneIconSvg : emailIconSvg;
    }

    // Update switch button
    if (switchMethodText) {
      switchMethodText.textContent = isPhone ? 'Login with Email' : 'Login with Phone';
    }
    if (switchMethodIcon) {
      switchMethodIcon.innerHTML = isPhone ? emailIconSvg : phoneIconSvg;
    }

    clearError();
  };

  // Hide all steps
  const hideAllSteps = () => {
    identifierStep?.classList.add('hidden');
    methodStep?.classList.add('hidden');
    passwordStep?.classList.add('hidden');
    otpStep?.classList.add('hidden');
    newUserPasswordStep?.classList.add('hidden');
    resendButton?.classList.add('hidden');
    switchMethodSection?.classList.add('hidden');
    backButton?.classList.add('hidden');
    submitButton?.classList.remove('hidden');
  };

  // Show step
  const showStep = (step: LoginStep) => {
    hideAllSteps();
    currentStep = step;

    switch (step) {
      case 'identifier':
        identifierStep?.classList.remove('hidden');
        // Only show switch button if both email and phone are configured
        if (hasMultipleIdentifiers) {
          switchMethodSection?.classList.remove('hidden');
        }
        if (submitText) submitText.textContent = 'Next';
        break;

      case 'method':
        methodStep?.classList.remove('hidden');
        backButton?.classList.remove('hidden');
        submitButton?.classList.add('hidden'); // Hide submit button, use method buttons instead

        // Show/hide method options based on config
        if (methodPasswordBtn) {
          methodPasswordBtn.classList.toggle('hidden', !hasPasswordAuth());
        }
        if (methodOtpBtn) {
          methodOtpBtn.classList.toggle('hidden', !hasOtpAuth());
        }

        // If only one method available, skip this step
        if (hasPasswordAuth() && !hasOtpAuth()) {
          selectedAuthMethod = 'password';
          showStep('password');
          return;
        }
        if (!hasPasswordAuth() && hasOtpAuth()) {
          selectedAuthMethod = 'verification-code';
          handleOtpMethodSelected();
          return;
        }
        break;

      case 'password':
        passwordStep?.classList.remove('hidden');
        backButton?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Sign In';
        break;

      case 'otp':
        otpStep?.classList.remove('hidden');
        resendButton?.classList.remove('hidden');
        backButton?.classList.remove('hidden');
        if (identifierDisplay) {
          identifierDisplay.textContent = currentIdentifierType === 'phone'
            ? `+${userIdentifier}`
            : userIdentifier;
        }
        if (submitText) submitText.textContent = 'Verify';
        startResendCountdown();
        break;

      case 'new-user-password':
        newUserPasswordStep?.classList.remove('hidden');
        backButton?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Create Account';
        break;
    }
  };

  // Handle OTP method selection
  const handleOtpMethodSelected = async () => {
    setSubmitLoading(true);
    clearError();

    try {
      console.log('[Sign-in] Initializing interaction...');
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.SignIn });

      console.log('[Sign-in] Sending verification code to:', userIdentifier);
      const response = await api.experience.createAndSendVerificationCode({
        identifier: getIdentifierObject(userIdentifier),
        interactionEvent: InteractionEvent.SignIn,
      });

      verificationId = response.verificationId;
      showStep('otp');
    } catch (error) {
      await handleApiError(error);
    } finally {
      setSubmitLoading(false);
    }
  };

  // Resend countdown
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

  // Validate identifier
  const validateIdentifier = (value: string): string | null => {
    if (!value) {
      return currentIdentifierType === 'phone' ? 'Phone number is required.' : 'Email is required.';
    }
    if (currentIdentifierType === 'phone' && !isValidPhoneNumber(value)) {
      return 'Please enter digits only with country code, without + (e.g., 919876543210).';
    }
    return null;
  };

  // Get identifier object for API
  const getIdentifierObject = (value: string) => {
    if (currentIdentifierType === 'phone') {
      return { type: 'phone' as const, value: normalizePhoneNumber(value) };
    }
    return { type: 'email' as const, value };
  };

  // Get Logto SignInIdentifier enum
  const getLogtoSignInIdentifier = () => {
    return currentIdentifierType === 'phone'
      ? LogtoSignInIdentifier.Phone
      : LogtoSignInIdentifier.Email;
  };

  // Initialize UI
  updateIdentifierUI();
  showStep('identifier');

  // Switch method button handler (phone/email toggle)
  switchMethodButton?.addEventListener('click', () => {
    currentIdentifierType = currentIdentifierType === 'phone' ? 'email' : 'phone';
    updateIdentifierUI();
    showStep('identifier');
  });

  // Method selection handlers
  methodPasswordBtn?.addEventListener('click', () => {
    selectedAuthMethod = 'password';
    showStep('password');
  });

  methodOtpBtn?.addEventListener('click', () => {
    selectedAuthMethod = 'verification-code';
    handleOtpMethodSelected();
  });

  // Back button handler
  backButton?.addEventListener('click', () => {
    clearError();
    switch (currentStep) {
      case 'method':
        showStep('identifier');
        break;
      case 'password':
        // Go back to method selection if both methods available, else identifier
        if (hasPasswordAuth() && hasOtpAuth()) {
          showStep('method');
        } else {
          showStep('identifier');
        }
        break;
      case 'otp':
        // Go back to method selection if both methods available, else identifier
        if (hasPasswordAuth() && hasOtpAuth()) {
          showStep('method');
        } else {
          showStep('identifier');
        }
        break;
      case 'new-user-password':
        showStep('otp');
        break;
      default:
        showStep('identifier');
    }
  });

  // Resend button handler
  resendButton?.addEventListener('click', async (event) => {
    event.preventDefault();
    clearError();

    try {
      await api.experience.initInteraction({ interactionEvent: InteractionEvent.SignIn });
      const response = await api.experience.createAndSendVerificationCode({
        identifier: getIdentifierObject(userIdentifier),
        interactionEvent: InteractionEvent.SignIn,
      });
      verificationId = response.verificationId;
      startResendCountdown();
    } catch (error) {
      await handleApiError(error);
    }
  });

  // Form submission
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSubmitLoading(true);
    clearError();

    try {
      const formData = new FormData(form);

      if (currentStep === 'identifier') {
        // Step 1: Collect identifier and move to method selection
        const rawIdentifier = formData.get('identifier')?.toString() ?? '';
        const validationError = validateIdentifier(rawIdentifier);
        if (validationError) {
          throw new Error(validationError);
        }

        userIdentifier = currentIdentifierType === 'phone'
          ? normalizePhoneNumber(rawIdentifier)
          : rawIdentifier;

        showStep('method');
        setSubmitLoading(false);
      } else if (currentStep === 'password') {
        // Step 3: Password authentication
        const password = formData.get('password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }

        console.log('[Sign-in] Initializing interaction...');
        await api.experience.initInteraction({ interactionEvent: InteractionEvent.SignIn });

        console.log('[Sign-in] Creating password verification...');
        const { verificationId: pwVerificationId } = await api.experience.createPasswordVerification({
          identifier: { type: getLogtoSignInIdentifier(), value: userIdentifier },
          password,
        });

        console.log('[Sign-in] Identifying user...');
        await api.experience.identifyUser({ verificationId: pwVerificationId });

        console.log('[Sign-in] Submitting interaction...');
        const { redirectTo } = await api.experience.submitInteraction();
        window.location.replace(redirectTo);
      } else if (currentStep === 'otp') {
        // Step 4: OTP verification
        const code = formData.get('verification-code')?.toString();

        if (!code) {
          throw new Error('Verification code is required.');
        }

        console.log('[Sign-in] Verifying code...');
        await api.experience.verifyVerificationCodeVerification({
          identifier: getIdentifierObject(userIdentifier),
          verificationId,
          code,
        });

        // Try to identify user
        try {
          console.log('[Sign-in] Identifying user...');
          await api.experience.identifyUser({ verificationId });

          console.log('[Sign-in] Submitting interaction...');
          const { redirectTo } = await api.experience.submitInteraction();
          window.location.replace(redirectTo);
        } catch (error: unknown) {
          const errorCode = (error as { code?: string })?.code;
          if (errorCode === 'user.user_not_exist') {
            // Check if registration is allowed
            const canRegister = currentIdentifierType === 'phone'
              ? isPhoneSignUpEnabled(config)
              : isEmailSignUpEnabled(config);

            if (!canRegister) {
              throw new Error(`No account found with this ${currentIdentifierType}. Registration is not enabled.`);
            }

            // Switch to Register flow
            await api.experience.updateInteractionEvent({
              interactionEvent: InteractionEvent.Register,
            });
            showStep('new-user-password');
            setSubmitLoading(false);
          } else {
            throw error;
          }
        }
      } else if (currentStep === 'new-user-password') {
        // Step 5: Create account for new user
        const password = formData.get('new-password')?.toString();
        const confirmPassword = formData.get('confirm-new-password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        await api.experience.addUserProfile({ type: 'password', value: password });
        await api.experience.identifyUser({ verificationId });

        const { redirectTo } = await api.experience.submitInteraction();
        window.location.replace(redirectTo);
      }
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });
});

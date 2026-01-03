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
  getSignUpIdentifiers,
  getSecondarySignUpIdentifiers,
  isPasswordRequired,
  type SignInExperienceConfig,
  type SignUpIdentifier,
} from '@logto/experience-sample-shared/sign-in-experience';
import { InteractionEvent } from '@logto/schemas';

import '@logto/experience-sample-shared/scss/normalized.scss';

const api = new Api({ baseUrl: window.location.origin });
const defaultResendCodeTimeout = 60;

/**
 * Step-based signup flow:
 * 1. primary-identifier: Enter primary identifier (email or phone)
 * 2. primary-otp: Verify primary identifier with OTP
 * 3. secondary-identifier: Enter secondary identifier (if configured)
 * 4. secondary-otp: Verify secondary identifier with OTP
 * 5. password: Set password
 * 6. Submit and redirect
 */
type SignupStep =
  | 'primary-identifier'
  | 'primary-otp'
  | 'secondary-identifier'
  | 'secondary-otp'
  | 'password';

interface IdentifierData {
  type: 'email' | 'phone';
  value: string;
  verificationId: string;
}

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

  // Get primary and secondary identifiers from config
  const primaryIdentifiers = getSignUpIdentifiers(config);
  const secondaryIdentifiers = getSecondarySignUpIdentifiers(config);
  const requiresPassword = isPasswordRequired(config);

  // Determine primary identifier type (email or phone)
  const primaryType: 'email' | 'phone' | null =
    primaryIdentifiers.includes('email') ? 'email' :
    primaryIdentifiers.includes('phone') ? 'phone' : null;

  // Determine secondary identifier type (opposite of primary, if configured)
  const secondaryConfig = secondaryIdentifiers.find(
    (si) => si.identifier === 'email' || si.identifier === 'phone'
  );
  const secondaryType: 'email' | 'phone' | null = secondaryConfig
    ? (secondaryConfig.identifier as 'email' | 'phone')
    : null;
  const hasSecondaryIdentifier = secondaryType !== null;

  console.log('[Sign-up] Primary identifier:', primaryType);
  console.log('[Sign-up] Secondary identifier:', secondaryType);
  console.log('[Sign-up] Requires password:', requiresPassword);

  // Form elements
  const form = document.querySelector('form');
  const submitText = document.getElementById('submit-text');
  const resendButton = document.getElementById('resend-button') as HTMLButtonElement | null;

  // Step containers
  const primaryIdentifierStep = document.getElementById('primary-identifier-step');
  const primaryOtpStep = document.getElementById('primary-otp-step');
  const secondaryIdentifierStep = document.getElementById('secondary-identifier-step');
  const secondaryOtpStep = document.getElementById('secondary-otp-step');
  const passwordStep = document.getElementById('password-step');

  // Primary identifier elements
  const primaryIdentifierLabel = document.getElementById('primary-identifier-label');
  const primaryIdentifierInput = document.getElementById('primary-identifier-input') as HTMLInputElement | null;
  const primaryOtpDisplay = document.getElementById('primary-otp-display');

  // Secondary identifier elements
  const secondaryIdentifierLabel = document.getElementById('secondary-identifier-label');
  const secondaryIdentifierInput = document.getElementById('secondary-identifier-input') as HTMLInputElement | null;
  const secondaryOtpDisplay = document.getElementById('secondary-otp-display');

  // State
  let currentStep: SignupStep = 'primary-identifier';
  let primaryData: IdentifierData | null = null;
  let secondaryData: IdentifierData | null = null;
  let resendTimeout: number | undefined;

  // Configure UI for primary identifier
  const configurePrimaryIdentifierUI = () => {
    if (!primaryType) return;

    const isPhone = primaryType === 'phone';
    if (primaryIdentifierLabel) {
      primaryIdentifierLabel.textContent = isPhone ? 'Phone number' : 'Email';
    }
    if (primaryIdentifierInput) {
      primaryIdentifierInput.type = isPhone ? 'tel' : 'email';
      primaryIdentifierInput.placeholder = isPhone ? '919876543210' : '';
    }
  };

  // Configure UI for secondary identifier
  const configureSecondaryIdentifierUI = () => {
    if (!secondaryType) return;

    const isPhone = secondaryType === 'phone';
    if (secondaryIdentifierLabel) {
      secondaryIdentifierLabel.textContent = isPhone ? 'Phone number' : 'Email';
    }
    if (secondaryIdentifierInput) {
      secondaryIdentifierInput.type = isPhone ? 'tel' : 'email';
      secondaryIdentifierInput.placeholder = isPhone ? '919876543210' : '';
    }
  };

  // Initialize UI
  configurePrimaryIdentifierUI();
  configureSecondaryIdentifierUI();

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

  // Hide all steps
  const hideAllSteps = () => {
    primaryIdentifierStep?.classList.add('hidden');
    primaryOtpStep?.classList.add('hidden');
    secondaryIdentifierStep?.classList.add('hidden');
    secondaryOtpStep?.classList.add('hidden');
    passwordStep?.classList.add('hidden');
    resendButton?.classList.add('hidden');
  };

  // Show specific step
  const showStep = (step: SignupStep) => {
    hideAllSteps();
    currentStep = step;

    switch (step) {
      case 'primary-identifier':
        primaryIdentifierStep?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Send verification code';
        break;

      case 'primary-otp':
        primaryOtpStep?.classList.remove('hidden');
        resendButton?.classList.remove('hidden');
        if (primaryOtpDisplay && primaryData) {
          primaryOtpDisplay.textContent = primaryData.value;
        }
        if (submitText) submitText.textContent = 'Verify';
        startResendCountdown();
        break;

      case 'secondary-identifier':
        secondaryIdentifierStep?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Send verification code';
        break;

      case 'secondary-otp':
        secondaryOtpStep?.classList.remove('hidden');
        resendButton?.classList.remove('hidden');
        if (secondaryOtpDisplay && secondaryData) {
          secondaryOtpDisplay.textContent = secondaryData.value;
        }
        if (submitText) submitText.textContent = 'Verify';
        startResendCountdown();
        break;

      case 'password':
        passwordStep?.classList.remove('hidden');
        if (submitText) submitText.textContent = 'Create account';
        break;
    }
  };

  // Validate identifier
  const validateIdentifier = (type: 'email' | 'phone', value: string): string | null => {
    if (!value) {
      return type === 'phone' ? 'Phone number is required.' : 'Email is required.';
    }
    if (type === 'phone' && !isValidPhoneNumber(value)) {
      return 'Please enter digits only with country code, without + (e.g., 919876543210).';
    }
    return null;
  };

  // Get identifier object for API
  const getIdentifierObject = (type: 'email' | 'phone', value: string) => {
    if (type === 'phone') {
      return { type: 'phone' as const, value: normalizePhoneNumber(value) };
    }
    return { type: 'email' as const, value };
  };

  // Resend button handler
  resendButton?.addEventListener('click', async (event) => {
    event.preventDefault();
    clearError();

    try {
      if (currentStep === 'primary-otp' && primaryData) {
        const response = await api.experience.createAndSendVerificationCode({
          identifier: getIdentifierObject(primaryData.type, primaryData.value),
          interactionEvent: InteractionEvent.Register,
        });
        primaryData.verificationId = response.verificationId;
        startResendCountdown();
      } else if (currentStep === 'secondary-otp' && secondaryData) {
        const response = await api.experience.createAndSendVerificationCode({
          identifier: getIdentifierObject(secondaryData.type, secondaryData.value),
          interactionEvent: InteractionEvent.Register,
        });
        secondaryData.verificationId = response.verificationId;
        startResendCountdown();
      }
    } catch (error) {
      await handleApiError(error);
    }
  });

  // Initialize the flow
  showStep('primary-identifier');

  // Form submission handler
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSubmitLoading(true);
    clearError();

    try {
      const formData = new FormData(form);

      if (currentStep === 'primary-identifier') {
        // Step 1: Collect primary identifier and send OTP
        if (!primaryType) {
          throw new Error('No primary identifier configured.');
        }

        const value = formData.get('primary-identifier')?.toString() ?? '';
        const validationError = validateIdentifier(primaryType, value);
        if (validationError) {
          throw new Error(validationError);
        }

        const normalizedValue = primaryType === 'phone' ? normalizePhoneNumber(value) : value;

        console.log('[Sign-up] Step 1: Initializing interaction...');
        await api.experience.initInteraction({ interactionEvent: InteractionEvent.Register });

        console.log('[Sign-up] Step 1: Sending OTP to primary identifier:', normalizedValue);
        const response = await api.experience.createAndSendVerificationCode({
          identifier: getIdentifierObject(primaryType, normalizedValue),
          interactionEvent: InteractionEvent.Register,
        });

        primaryData = {
          type: primaryType,
          value: normalizedValue,
          verificationId: response.verificationId,
        };

        console.log('[Sign-up] Step 1: Verification ID:', response.verificationId);
        showStep('primary-otp');
        setSubmitLoading(false);
      } else if (currentStep === 'primary-otp') {
        // Step 2: Verify primary OTP
        const code = formData.get('primary-otp')?.toString();
        if (!code) {
          throw new Error('Verification code is required.');
        }
        if (!primaryData) {
          throw new Error('Primary identifier data missing.');
        }

        console.log('[Sign-up] Step 2: Verifying primary OTP...');
        await api.experience.verifyVerificationCodeVerification({
          identifier: getIdentifierObject(primaryData.type, primaryData.value),
          verificationId: primaryData.verificationId,
          code,
        });
        console.log('[Sign-up] Step 2: Primary OTP verified.');

        // Move to secondary identifier or password
        if (hasSecondaryIdentifier) {
          showStep('secondary-identifier');
        } else if (requiresPassword) {
          showStep('password');
        } else {
          // No secondary identifier, no password - complete registration
          await completeRegistration();
        }
        setSubmitLoading(false);
      } else if (currentStep === 'secondary-identifier') {
        // Step 3: Collect secondary identifier and send OTP
        if (!secondaryType) {
          throw new Error('No secondary identifier configured.');
        }

        const value = formData.get('secondary-identifier')?.toString() ?? '';
        const validationError = validateIdentifier(secondaryType, value);
        if (validationError) {
          throw new Error(validationError);
        }

        const normalizedValue = secondaryType === 'phone' ? normalizePhoneNumber(value) : value;

        console.log('[Sign-up] Step 3: Sending OTP to secondary identifier:', normalizedValue);
        const response = await api.experience.createAndSendVerificationCode({
          identifier: getIdentifierObject(secondaryType, normalizedValue),
          interactionEvent: InteractionEvent.Register,
        });

        secondaryData = {
          type: secondaryType,
          value: normalizedValue,
          verificationId: response.verificationId,
        };

        console.log('[Sign-up] Step 3: Secondary verification ID:', response.verificationId);
        showStep('secondary-otp');
        setSubmitLoading(false);
      } else if (currentStep === 'secondary-otp') {
        // Step 4: Verify secondary OTP
        const code = formData.get('secondary-otp')?.toString();
        if (!code) {
          throw new Error('Verification code is required.');
        }
        if (!secondaryData) {
          throw new Error('Secondary identifier data missing.');
        }

        console.log('[Sign-up] Step 4: Verifying secondary OTP...');
        await api.experience.verifyVerificationCodeVerification({
          identifier: getIdentifierObject(secondaryData.type, secondaryData.value),
          verificationId: secondaryData.verificationId,
          code,
        });
        console.log('[Sign-up] Step 4: Secondary OTP verified.');

        // Move to password or complete registration
        if (requiresPassword) {
          showStep('password');
        } else {
          await completeRegistration();
        }
        setSubmitLoading(false);
      } else if (currentStep === 'password') {
        // Step 5: Set password and complete registration
        const password = formData.get('password')?.toString();
        const confirmPassword = formData.get('confirm-password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        console.log('[Sign-up] Step 5: Adding password to profile...');
        await api.experience.addUserProfile({ type: 'password', value: password });

        await completeRegistration();
      }
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });

  // Complete registration by adding identifiers and submitting
  async function completeRegistration() {
    try {
      // Add primary identifier to profile
      if (primaryData) {
        console.log('[Sign-up] Adding primary identifier to profile:', primaryData.type);
        await api.experience.addUserProfile({
          type: primaryData.type,
          verificationId: primaryData.verificationId,
        });
      }

      // Add secondary identifier to profile
      if (secondaryData) {
        console.log('[Sign-up] Adding secondary identifier to profile:', secondaryData.type);
        await api.experience.addUserProfile({
          type: secondaryData.type,
          verificationId: secondaryData.verificationId,
        });
      }

      // Identify user with primary verification
      if (primaryData) {
        console.log('[Sign-up] Identifying user...');
        await api.experience.identifyUser({ verificationId: primaryData.verificationId });
      }

      // Submit interaction
      console.log('[Sign-up] Submitting interaction...');
      const { redirectTo } = await api.experience.submitInteraction();
      window.location.replace(redirectTo);
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  }
});

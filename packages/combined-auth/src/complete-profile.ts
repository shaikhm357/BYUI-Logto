import { Api } from '@logto/experience-sample-shared';
import { applyBranding, clearError, handleApiError, setSubmitLoading } from '@logto/experience-sample-shared/utils';

import '@logto/experience-sample-shared/scss/normalized.scss';

const api = new Api({ baseUrl: window.location.origin });

window.addEventListener('load', () => {
  // Apply branding from Logto config
  void applyBranding();

  const form = document.querySelector('form');
  const passwordFields = document.getElementById('password-fields');
  const phoneFields = document.getElementById('phone-fields');

  // Get missing fields from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const email = urlParams.get('email');
  const missingParam = urlParams.get('missing');
  const missingFields = missingParam ? missingParam.split(',') : [];

  if (!email || missingFields.length === 0) {
    // Redirect back to sign-up if no context provided
    window.location.replace('./sign-up.html');
    return;
  }

  // Show the required fields
  if (missingFields.includes('password')) {
    passwordFields?.classList.remove('hidden');
  }
  if (missingFields.includes('phone')) {
    phoneFields?.classList.remove('hidden');
  }

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSubmitLoading(true);
    clearError();

    try {
      const formData = new FormData(form);

      // Add password if required
      if (missingFields.includes('password')) {
        const password = formData.get('password')?.toString();
        const confirmPassword = formData.get('confirm-password')?.toString();

        if (!password) {
          throw new Error('Password is required.');
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        await api.experience.addUserProfile({ type: 'password', value: password });
      }

      // Add phone if required
      if (missingFields.includes('phone')) {
        const phone = formData.get('phone')?.toString();

        if (!phone) {
          throw new Error('Phone number is required.');
        }

        // Note: For phone, you might need to verify it first depending on your Logto config
        // This is a simplified version that just adds the phone number
        await api.experience.addUserProfile({ type: 'phone', value: phone });
      }

      /**
       * Submit the interaction after adding the missing profile fields
       */
      const { redirectTo } = await api.experience.submitInteraction();
      window.location.replace(redirectTo);
    } catch (error) {
      await handleApiError(error);
      setSubmitLoading(false);
    }
  });
});

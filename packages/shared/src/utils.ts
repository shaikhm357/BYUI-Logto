export const setSubmitLoading = (isLoading: boolean) => {
  const submitButton = document.querySelector('.submit-button');

  if (isLoading) {
    submitButton?.setAttribute('disabled', 'disabled');
    submitButton?.classList.add('loading');
  } else {
    submitButton?.removeAttribute('disabled');
    submitButton?.classList.remove('loading');
  }
};

/**
 * Extract error message from various error formats (sync)
 */
const extractErrorMessage = (error: unknown): string | undefined => {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  const errorObj = error as Record<string, unknown>;

  // Format 1: HttpResponse from API client - { error: { code, message } }
  if (errorObj.error && typeof errorObj.error === 'object') {
    const nestedError = errorObj.error as Record<string, unknown>;
    if (typeof nestedError.message === 'string') {
      return nestedError.message;
    }
  }

  // Format 2: Direct API error response - { code, message }
  if (typeof errorObj.message === 'string') {
    return errorObj.message;
  }

  // Format 3: Fetch Response object - try to get statusText
  if (typeof errorObj.statusText === 'string' && errorObj.statusText) {
    return errorObj.statusText;
  }

  return undefined;
};

/**
 * Extract error message from API response (async)
 * Handles cases where the response body hasn't been parsed yet
 */
export const extractApiError = async (error: unknown): Promise<string> => {
  // First try sync extraction
  const syncMessage = extractErrorMessage(error);
  if (syncMessage) {
    return syncMessage;
  }

  // Check if it's a Response-like object with unparsed body
  if (error && typeof error === 'object') {
    const errorObj = error as Record<string, unknown>;

    // Check if it's a Response object (has ok, status, and json method)
    if (
      typeof errorObj.ok === 'boolean' &&
      typeof errorObj.status === 'number' &&
      typeof errorObj.json === 'function'
    ) {
      try {
        // Try to parse the response body
        const body = await (errorObj.json as () => Promise<unknown>)();
        if (body && typeof body === 'object' && 'message' in body) {
          return (body as { message: string }).message;
        }
      } catch {
        // Body might already be consumed or not JSON
      }
    }

    // Check if it's an HttpResponse with a body property that's a Response
    if (errorObj.body && typeof errorObj.body === 'object') {
      const bodyMessage = extractErrorMessage(errorObj.body);
      if (bodyMessage) {
        return bodyMessage;
      }
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred. Please try again.';
};

/**
 * Display error message in the error container
 */
const displayError = (message: string) => {
  const errorContainer = document.querySelector('.error-message');
  if (errorContainer) {
    errorContainer.classList.remove('hidden');
    errorContainer.innerHTML = message;
  }
};

/**
 * Handle error synchronously (for backwards compatibility)
 */
export const handleError = (error: unknown) => {
  const extractedMessage = extractErrorMessage(error);
  const errorMessage = extractedMessage ?? (error instanceof Error ? error.message : 'An unexpected error occurred. Please try again.');
  displayError(errorMessage);
  console.error(error);
};

/**
 * Handle API error with async extraction (use this for API calls)
 * This properly extracts error messages from unparsed response bodies
 */
export const handleApiError = async (error: unknown) => {
  const errorMessage = await extractApiError(error);
  displayError(errorMessage);
  console.error(error);
};

export const clearError = () => {
  const errorContainer = document.querySelector('.error-message');
  if (errorContainer) {
    errorContainer.innerHTML = '';
    errorContainer.classList.add('hidden');
  }
};

/**
 * Apply branding from Logto sign-in experience config
 */
export const applyBranding = async () => {
  console.log('[Branding] applyBranding called');
  const logoElements = document.querySelectorAll<HTMLImageElement>('.logo');
  console.log('[Branding] Found logo elements:', logoElements.length);

  try {
    console.log('[Branding] Fetching sign-in-exp...');
    const response = await fetch('/api/.well-known/sign-in-exp', {
      method: 'GET',
      credentials: 'same-origin',
    });
    console.log('[Branding] Response status:', response.status);

    if (!response.ok) {
      console.warn('[Branding] Failed to fetch sign-in experience config');
      // Show logos and form even if fetch fails
      logoElements.forEach((img) => img.classList.add('branding-loaded'));
      document.body.classList.add('branding-ready');
      return;
    }

    const config = await response.json();
    console.log('Sign-in experience config:', config);

    // Apply logo
    const logoUrl = config.branding?.logoUrl;
    if (logoUrl) {
      logoElements.forEach((img) => {
        img.src = logoUrl;
        // Show logo after src is set
        img.onload = () => img.classList.add('branding-loaded');
        img.onerror = () => img.classList.add('branding-loaded');
      });
    } else {
      // No custom logo - show default logo
      logoElements.forEach((img) => img.classList.add('branding-loaded'));
    }

    // Apply primary color as CSS variable
    const primaryColor = config.color?.primaryColor;
    console.log('Primary color from config:', primaryColor);

    if (primaryColor) {
      // Ensure color is in hex format
      const hexColor = primaryColor.startsWith('#') ? primaryColor : `#${primaryColor}`;
      console.log('Applying brand color:', hexColor);

      // Apply to document root with !important via style tag for higher specificity
      const styleId = 'logto-branding-styles';
      let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }

      const hoverColor = adjustColor(hexColor, -10);
      const pressedColor = adjustColor(hexColor, -20);
      const loadingColor = adjustColor(hexColor, 30);
      const focusShadow = hexToRgba(hexColor, 0.15);
      const focusShadowStrong = hexToRgba(hexColor, 0.3);

      styleEl.textContent = `
        body {
          --color-brand-default: ${hexColor} !important;
          --color-brand-hover: ${hoverColor} !important;
          --color-brand-pressed: ${pressedColor} !important;
          --color-brand-loading: ${loadingColor} !important;
          --color-brand-focus-shadow: ${focusShadow} !important;
          --color-brand-40: ${hexColor} !important;
          --color-brand-50: ${hoverColor} !important;
          --color-brand-30: ${pressedColor} !important;
          --color-brand-70: ${loadingColor} !important;
        }
      `;

      console.log('Brand colors applied successfully');
    }

    // Mark branding as ready to show the form
    document.body.classList.add('branding-ready');

    // Apply favicon
    const favicon = config.branding?.favicon;
    if (favicon) {
      const faviconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (faviconLink) {
        faviconLink.href = favicon;
      } else {
        const newFavicon = document.createElement('link');
        newFavicon.rel = 'icon';
        newFavicon.href = favicon;
        document.head.appendChild(newFavicon);
      }
    }
  } catch (error) {
    console.warn('Error applying branding:', error);
    // Show logos and form even if error occurs
    logoElements.forEach((img) => img.classList.add('branding-loaded'));
    document.body.classList.add('branding-ready');
  }
};

/**
 * Adjust color brightness
 * @param hex - Hex color string
 * @param percent - Percentage to adjust (-100 to 100, positive = lighter, negative = darker)
 */
const adjustColor = (hex: string, percent: number): string => {
  // Remove # if present
  const cleanHex = hex.replace('#', '');

  // Parse RGB values
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  // Adjust each channel - use absolute adjustment for very dark colors
  const adjust = (value: number) => {
    if (percent > 0) {
      // Lighten: move toward 255
      const adjusted = value + ((255 - value) * percent) / 100;
      return Math.min(255, Math.max(0, Math.round(adjusted)));
    } else {
      // Darken: move toward 0 (but for black, we can't go darker)
      const adjusted = value + (value * percent) / 100;
      return Math.min(255, Math.max(0, Math.round(adjusted)));
    }
  };

  const newR = adjust(r).toString(16).padStart(2, '0');
  const newG = adjust(g).toString(16).padStart(2, '0');
  const newB = adjust(b).toString(16).padStart(2, '0');

  return `#${newR}${newG}${newB}`;
};

/**
 * Convert hex color to rgba
 * @param hex - Hex color string
 * @param alpha - Alpha value (0-1)
 */
const hexToRgba = (hex: string, alpha: number): string => {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Normalize phone number for API calls
 * Logto expects phone numbers WITHOUT the + prefix (just digits with country code)
 */
export const normalizePhoneNumber = (phone: string): string => {
  // Remove all non-digit characters (including +)
  const digitsOnly = phone.replace(/\D/g, '');

  return digitsOnly;
};

/**
 * Validate phone number format
 * Accepts phone numbers with country code (7-15 digits only, no + prefix)
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  // Reject if contains + or any non-digit characters
  if (/\D/.test(phone.trim())) {
    return false;
  }

  // Valid phone: 7-15 digits, starting with non-zero
  const phoneRegex = /^[1-9]\d{6,14}$/;
  return phoneRegex.test(phone.trim());
};

/**
 * Format phone number for display
 */
export const formatPhoneForDisplay = (phone: string): string => {
  // Return with + prefix for display
  const normalized = normalizePhoneNumber(phone);
  return '+' + normalized;
};

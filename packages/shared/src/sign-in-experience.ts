/**
 * Sign-in Experience Configuration
 * Fetches configuration from Logto's /.well-known/sign-in-exp endpoint
 */

// Types based on Logto's sign-in experience schema
export type SignUpIdentifier = 'username' | 'email' | 'phone';
export type SignInIdentifier = 'username' | 'email' | 'phone';

export interface SecondaryIdentifier {
  identifier: SignUpIdentifier;
  verify: boolean;
}

export interface SignUpConfig {
  identifiers: SignUpIdentifier[];
  password: boolean;
  verify: boolean;
  secondaryIdentifiers?: SecondaryIdentifier[];
}

export interface SignInMethod {
  identifier: SignInIdentifier;
  password: boolean;
  verificationCode: boolean;
  isPasswordPrimary?: boolean;
}

export interface SignInConfig {
  methods: SignInMethod[];
}

export interface SocialConnector {
  id: string;
  target: string;
  name: Record<string, string>;
  logo: string;
  logoDark?: string;
  platform: 'Web' | 'Universal' | 'Native';
}

export interface PasswordPolicy {
  length?: {
    min: number;
    max: number;
  };
  characterTypes?: {
    min: number;
  };
  rejects?: {
    pwned: boolean;
    repetitionAndSequence: boolean;
    userInfo: boolean;
    words: string[];
  };
}

export interface SignInExperienceConfig {
  signInMode: 'SignIn' | 'Register' | 'SignInAndRegister';
  signUp: SignUpConfig;
  signIn: SignInConfig;
  socialConnectors: SocialConnector[];
  passwordPolicy: PasswordPolicy;
  color: {
    primaryColor: string;
    darkPrimaryColor: string;
    isDarkModeEnabled: boolean;
  };
  branding: {
    logoUrl?: string;
    darkLogoUrl?: string;
    favicon?: string;
  };
}

// Cache the config to avoid multiple fetches
let cachedConfig: SignInExperienceConfig | null = null;

/**
 * Clear the cached config (useful when config changes)
 */
export function clearSignInExperienceCache(): void {
  cachedConfig = null;
}

/**
 * Fetch sign-in experience configuration from Logto
 */
export async function getSignInExperienceConfig(
  skipCache = false
): Promise<SignInExperienceConfig> {
  if (cachedConfig && !skipCache) {
    return cachedConfig;
  }

  const response = await fetch('/api/.well-known/sign-in-exp', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store', // Prevent browser caching
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch sign-in experience config: ${response.status}`);
  }

  const rawConfig = await response.json();

  // Debug: Log raw response
  console.log('Raw sign-in-exp response:', rawConfig);

  // Normalize the config to handle different API response structures
  cachedConfig = {
    signInMode: rawConfig.signInMode ?? 'SignInAndRegister',
    signUp: {
      identifiers: rawConfig.signUp?.identifiers ?? [],
      password: rawConfig.signUp?.password ?? false,
      verify: rawConfig.signUp?.verify ?? false,
      secondaryIdentifiers: rawConfig.signUp?.secondaryIdentifiers ?? [],
    },
    signIn: {
      methods: rawConfig.signIn?.methods ?? [],
    },
    socialConnectors: rawConfig.socialConnectors ?? [],
    passwordPolicy: rawConfig.passwordPolicy ?? { length: { min: 8, max: 256 } },
    color: rawConfig.color ?? {},
    branding: rawConfig.branding ?? {},
  };

  return cachedConfig;
}

/**
 * Check if email sign-up is enabled (primary or secondary)
 */
export function isEmailSignUpEnabled(config: SignInExperienceConfig): boolean {
  // Check primary identifiers
  if (config.signUp.identifiers.includes('email')) {
    return true;
  }
  // Check secondary identifiers
  return (
    config.signUp.secondaryIdentifiers?.some((si) => si.identifier === 'email') ?? false
  );
}

/**
 * Check if phone sign-up is enabled (primary or secondary)
 */
export function isPhoneSignUpEnabled(config: SignInExperienceConfig): boolean {
  // Check primary identifiers
  if (config.signUp.identifiers.includes('phone')) {
    return true;
  }
  // Check secondary identifiers
  return (
    config.signUp.secondaryIdentifiers?.some((si) => si.identifier === 'phone') ?? false
  );
}

/**
 * Check if username sign-up is enabled
 */
export function isUsernameSignUpEnabled(config: SignInExperienceConfig): boolean {
  return config.signUp.identifiers.includes('username');
}

/**
 * Check if password is required for sign-up
 */
export function isPasswordRequired(config: SignInExperienceConfig): boolean {
  return config.signUp.password;
}

/**
 * Check if verification is required for sign-up
 */
export function isVerificationRequired(config: SignInExperienceConfig): boolean {
  return config.signUp.verify;
}

/**
 * Get sign-in method for a specific identifier
 */
export function getSignInMethod(
  config: SignInExperienceConfig,
  identifier: SignInIdentifier
): SignInMethod | undefined {
  return config.signIn.methods.find((m) => m.identifier === identifier);
}

/**
 * Check if social sign-in is enabled
 */
export function isSocialSignInEnabled(config: SignInExperienceConfig): boolean {
  return config.socialConnectors.length > 0;
}

/**
 * Get enabled social connectors
 */
export function getSocialConnectors(config: SignInExperienceConfig): SocialConnector[] {
  return config.socialConnectors;
}

/**
 * Check if registration is enabled
 */
export function isRegistrationEnabled(config: SignInExperienceConfig): boolean {
  return config.signInMode === 'Register' || config.signInMode === 'SignInAndRegister';
}

/**
 * Check if sign-in is enabled
 */
export function isSignInEnabled(config: SignInExperienceConfig): boolean {
  return config.signInMode === 'SignIn' || config.signInMode === 'SignInAndRegister';
}

/**
 * Get the list of all enabled sign-up identifiers (primary + secondary)
 */
export function getAllSignUpIdentifiers(config: SignInExperienceConfig): SignUpIdentifier[] {
  const identifiers = [...config.signUp.identifiers];
  const secondaryIds =
    config.signUp.secondaryIdentifiers?.map((si) => si.identifier) ?? [];

  // Add secondary identifiers that aren't already in the list
  for (const id of secondaryIds) {
    if (!identifiers.includes(id)) {
      identifiers.push(id);
    }
  }

  return identifiers;
}

/**
 * Get the list of primary sign-up identifiers only
 */
export function getSignUpIdentifiers(config: SignInExperienceConfig): SignUpIdentifier[] {
  return config.signUp.identifiers;
}

/**
 * Get the list of secondary sign-up identifiers
 */
export function getSecondarySignUpIdentifiers(
  config: SignInExperienceConfig
): SecondaryIdentifier[] {
  return config.signUp.secondaryIdentifiers ?? [];
}

/**
 * Get the list of enabled sign-in identifiers
 */
export function getSignInIdentifiers(config: SignInExperienceConfig): SignInIdentifier[] {
  return config.signIn.methods.map((m) => m.identifier);
}

/**
 * Get the primary identifier for sign-up (first in the list)
 */
export function getPrimarySignUpIdentifier(
  config: SignInExperienceConfig
): SignUpIdentifier | undefined {
  return config.signUp.identifiers[0];
}

/**
 * Get the primary identifier for sign-in (first in the list)
 */
export function getPrimarySignInIdentifier(
  config: SignInExperienceConfig
): SignInIdentifier | undefined {
  const method = config.signIn.methods[0];
  return method?.identifier;
}

/**
 * Check if both email and phone sign-up are enabled (considering both primary and secondary)
 */
export function hasMultipleSignUpIdentifiers(config: SignInExperienceConfig): boolean {
  const allIdentifiers = getAllSignUpIdentifiers(config);
  const emailPhoneIdentifiers = allIdentifiers.filter(
    (id) => id === 'email' || id === 'phone'
  );
  return emailPhoneIdentifiers.length > 1;
}

/**
 * Check if both email and phone sign-in are enabled
 */
export function hasMultipleSignInIdentifiers(config: SignInExperienceConfig): boolean {
  const identifiers = config.signIn.methods
    .map((m) => m.identifier)
    .filter((id) => id === 'email' || id === 'phone');
  return identifiers.length > 1;
}

/**
 * Get sign-in methods for phone
 */
export function getPhoneSignInMethod(config: SignInExperienceConfig): SignInMethod | undefined {
  return config.signIn.methods.find((m) => m.identifier === 'phone');
}

/**
 * Get sign-in methods for email
 */
export function getEmailSignInMethod(config: SignInExperienceConfig): SignInMethod | undefined {
  return config.signIn.methods.find((m) => m.identifier === 'email');
}

/**
 * Check if phone verification is required during sign-up
 */
export function isPhoneVerificationRequired(config: SignInExperienceConfig): boolean {
  // Check if phone is a primary identifier with verify flag
  if (config.signUp.identifiers.includes('phone') && config.signUp.verify) {
    return true;
  }
  // Check secondary identifiers
  const phoneSecondary = config.signUp.secondaryIdentifiers?.find(
    (si) => si.identifier === 'phone'
  );
  return phoneSecondary?.verify ?? false;
}

/**
 * Check if email verification is required during sign-up
 */
export function isEmailVerificationRequired(config: SignInExperienceConfig): boolean {
  // Check if email is a primary identifier with verify flag
  if (config.signUp.identifiers.includes('email') && config.signUp.verify) {
    return true;
  }
  // Check secondary identifiers
  const emailSecondary = config.signUp.secondaryIdentifiers?.find(
    (si) => si.identifier === 'email'
  );
  return emailSecondary?.verify ?? false;
}

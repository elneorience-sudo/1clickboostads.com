export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong';

export interface PasswordEvaluation {
  hasMinLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasMixedCase: boolean;
  hasSpecial: boolean;
  isValidPolicy: boolean;
  level: PasswordStrengthLevel;
  labelKh: string;
  labelEn: string;
  segments: 0 | 1 | 2 | 3;
}

export function evaluatePasswordStrength(password: string): PasswordEvaluation {
  const pw = password || '';
  if (!pw) {
    return {
      hasMinLength: false,
      hasLetter: false,
      hasNumber: false,
      hasMixedCase: false,
      hasSpecial: false,
      isValidPolicy: false,
      level: 'empty',
      labelKh: '',
      labelEn: '',
      segments: 0,
    };
  }

  const hasMinLength = pw.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasMixedCase = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSpecial = /[^A-Za-z0-9]/.test(pw);

  const isValidPolicy = hasMinLength && hasLetter && hasNumber;

  if (!isValidPolicy) {
    return {
      hasMinLength,
      hasLetter,
      hasNumber,
      hasMixedCase,
      hasSpecial,
      isValidPolicy: false,
      level: 'weak',
      labelKh: 'ខ្សោយ (Weak)',
      labelEn: 'Weak',
      segments: 1,
    };
  }

  // Meets minimum policy (8+ chars, letters + numbers). Upgrade to Strong when extra complexity/length exists.
  const bonusScore =
    (pw.length >= 12 ? 1 : 0) +
    (hasMixedCase ? 1 : 0) +
    (hasSpecial ? 1 : 0);

  if (bonusScore >= 2 || (pw.length >= 10 && (hasMixedCase || hasSpecial))) {
    return {
      hasMinLength,
      hasLetter,
      hasNumber,
      hasMixedCase,
      hasSpecial,
      isValidPolicy: true,
      level: 'strong',
      labelKh: 'រឹងមាំ (Strong)',
      labelEn: 'Strong',
      segments: 3,
    };
  }

  return {
    hasMinLength,
    hasLetter,
    hasNumber,
    hasMixedCase,
    hasSpecial,
    isValidPolicy: true,
    level: 'medium',
    labelKh: 'មធ្យម (Medium)',
    labelEn: 'Medium',
    segments: 2,
  };
}

export function validateNewPasswordPolicy(
  newPassword: string,
  currentPassword?: string
): string | null {
  const evalResult = evaluatePasswordStrength(newPassword);
  if (!evalResult.hasMinLength) {
    return 'លេខសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៨ តួអក្សរ!';
  }
  if (!evalResult.hasLetter || !evalResult.hasNumber) {
    return 'លេខសម្ងាត់ថ្មីត្រូវរួមបញ្ចូលទាំងតួអក្សរ (a-z) និងលេខ (0-9)!';
  }
  if (currentPassword && newPassword === currentPassword) {
    return 'លេខសម្ងាត់ថ្មីមិនអាចដូចគ្នានឹងលេខសម្ងាត់ចាស់បានទេ!';
  }
  return null;
}

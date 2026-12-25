export const usernamePattern = "^[A-Za-z0-9_.]{3,30}$";
const usernameRegex = new RegExp(usernamePattern);

export const maxPasswordLength = 128;

export function isValidUsername(value: string) {
  return usernameRegex.test(value);
}

export function isValidPassword(value: string) {
  return value.length > 0 && [...value].length <= maxPasswordLength;
}

export function normalizeUsername(value: string) {
  return value.toLowerCase();
}

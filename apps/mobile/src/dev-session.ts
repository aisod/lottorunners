import { ROLES } from "./data";
export const devAutoLogin = __DEV__ && process.env.EXPO_PUBLIC_DEV_AUTOLOGIN === "1";
export const switchableRoles = devAutoLogin ? ROLES : [];

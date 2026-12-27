/** True only in the bundle that ships inside the Android app (`vite build --mode android`). */
export const NATIVE = import.meta.env.MODE === 'android'

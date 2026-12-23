/** Running inside the Android/iOS app (phone or tablet). */
export const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

if (IS_MOBILE) document.documentElement.classList.add("mobile");

export const IS_MAC_DESKTOP = !IS_MOBILE && /Mac/i.test(navigator.platform);
if (IS_MAC_DESKTOP) document.documentElement.classList.add("mac");

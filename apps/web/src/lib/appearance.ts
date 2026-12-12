/**
 * Clerk appearance.
 *
 * Clerk draws the sign-in and account panels. These values keep the same
 * paper, ink and vermilion as the rest of Mediatic, so the identity step
 * looks like part of the product rather than a third-party screen.
 */
export const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "#d23f22",
    colorBackground: "#f4f1ea",
    colorText: "#16130f",
    colorInputBackground: "#fbf9f4",
    colorInputText: "#16130f",
    colorTextSecondary: "#5d574c",
    colorDivider: "#d9d3c4",
    borderRadius: "3px",
    fontFamily: '"Archivo", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  elements: {
    card: "mediatic-clerk-card",
    cardBox: "mediatic-clerk-card",
    formButtonPrimary: "mediatic-clerk-primary",
    formButtonPrimary__hover: "mediatic-clerk-primary:hover",
    formFieldInput__focus: "mediatic-clerk-input:focus",
    footerActionLink: "mediatic-clerk-link",
    identityPreview: "mediatic-clerk-preview",
  },
} as const;

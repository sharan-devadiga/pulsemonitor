export const readCsrfToken = () => {
  const match = document.cookie.split("; ").find((part) => part.startsWith("csrfToken="));
  return match ? decodeURIComponent(match.split("=")[1]) : "";
};

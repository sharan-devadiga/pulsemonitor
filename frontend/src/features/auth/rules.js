export const passwordRules = {
  required: "Password is required",
  pattern: {
    value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@.#$!%*?&])[A-Za-z\d@.#$!%*?&]{8,64}$/,
    message: "Use 8 to 64 characters with upper and lower case letters, a digit and one of @.#$!%*?&",
  },
};

export const emailRules = {
  required: "Email is required",
  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address" },
};

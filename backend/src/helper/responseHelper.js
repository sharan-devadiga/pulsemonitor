export const send = (res, responseData, data = {}) => {
  const { code, message } = responseData;
  return res.status(code).send({
    responseCode: code,
    responseMessage: message,
    responseData: data,
  });
};

export const setErrResMsg = (response, parameter) => {
  return {
    ...response,
    message: `${parameter} ${response.message}`,
  };
};

export const paginated = (rows, count, page, limit) => ({
  items: rows,
  pagination: {
    page,
    limit,
    total: count,
    totalPages: Math.max(1, Math.ceil(count / limit)),
  },
});

import { setErrResMsg } from "./responseHelper.js";

export class AppError extends Error {
  constructor(response, parameter, data = {}) {
    super(parameter ? `${parameter} ${response.message}` : response.message);
    this.name = "AppError";
    this.response = parameter ? setErrResMsg(response, parameter) : response;
    this.data = data;
  }
}

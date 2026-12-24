import type { Response } from "express";
import type { ApiResponse, PaginationMeta } from "../types/common.types";

export function sendSuccess<T>(
  res: Response,
  message: string,
  data?: T,
  statusCode = 200,
): Response<ApiResponse<T>> {
  const payload: ApiResponse<T> = {
    success: true,
    message,
    ...(data !== undefined ? { data } : {}),
  };
  return res.status(statusCode).json(payload);
}

export function sendPaginated<T>(
  res: Response,
  message: string,
  data: T[],
  meta: PaginationMeta,
  statusCode = 200,
): Response<ApiResponse<T[]>> {
  const payload: ApiResponse<T[]> = {
    success: true,
    message,
    data,
    meta,
  };
  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  code: string,
  details?: unknown,
): Response<ApiResponse<never>> {
  const payload: ApiResponse<never> = {
    success: false,
    message,
    error: {
      code,
      ...(details !== undefined ? { details } : {}),
    },
  };
  return res.status(statusCode).json(payload);
}

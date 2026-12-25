import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import * as policiesService from "../services/policies.service";
import { sendSuccess } from "../utils/api-response";
import type { listPoliciesQuerySchema } from "../validators/policies.validator";

export async function listPolicies(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<
      typeof listPoliciesQuerySchema
    >;
    const policies = await policiesService.listPolicies(query);
    sendSuccess(res, "Policies retrieved", policies);
  } catch (error) {
    next(error);
  }
}

export async function getPolicy(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const policy = await policiesService.getPolicy(String(req.params.id));
    sendSuccess(res, "Policy retrieved", policy);
  } catch (error) {
    next(error);
  }
}

export async function createPolicy(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const policy = await policiesService.createPolicy(req.body);
    sendSuccess(res, "Policy created", policy, 201);
  } catch (error) {
    next(error);
  }
}

export async function updatePolicy(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const policy = await policiesService.updatePolicy(
      String(req.params.id),
      req.body,
    );
    sendSuccess(res, "Policy updated", policy);
  } catch (error) {
    next(error);
  }
}

export async function deletePolicy(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await policiesService.deletePolicy(String(req.params.id));
    sendSuccess(res, "Policy deleted");
  } catch (error) {
    next(error);
  }
}


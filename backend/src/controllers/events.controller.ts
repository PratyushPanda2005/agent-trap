import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import * as eventsService from "../services/events.service";
import { sendPaginated, sendSuccess } from "../utils/api-response";
import type {
  listEventsQuerySchema,
  listToolCallsQuerySchema,
} from "../validators/events.validator";

export async function listEvents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<typeof listEventsQuerySchema>;
    const result = await eventsService.listEvents(query);
    sendPaginated(res, "Security events retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listThreats(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<typeof listEventsQuerySchema>;
    const result = await eventsService.listThreats(query);
    sendPaginated(res, "Threats retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getEvent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const event = await eventsService.getEvent(String(req.params.id));
    sendSuccess(res, "Security event retrieved", event);
  } catch (error) {
    next(error);
  }
}

export async function createEvent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const event = await eventsService.createEvent(req.body);
    sendSuccess(res, "Security event recorded", event, 201);
  } catch (error) {
    next(error);
  }
}

export async function listToolCalls(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<
      typeof listToolCallsQuerySchema
    >;
    const result = await eventsService.listToolCalls(query);
    sendPaginated(res, "Tool calls retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}


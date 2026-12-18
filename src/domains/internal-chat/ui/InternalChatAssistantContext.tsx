"use client";
import { createContext, useContext, type ReactNode } from "react";
export const InternalChatAssistantContext = createContext<
  ((active: boolean) => ReactNode) | null
>(null);
export const useInternalChatAssistant = () =>
  useContext(InternalChatAssistantContext);

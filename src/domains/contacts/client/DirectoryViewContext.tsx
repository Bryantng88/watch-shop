"use client";
import { createContext, type Dispatch, type SetStateAction } from "react";
import type { DirectoryView } from "../shared/contact-directory";
export type DirectoryNavigationState={label:string;value:DirectoryView;items:{value:DirectoryView;label:string;count?:number}[];onChange:(value:DirectoryView)=>void};
export const DirectoryViewContext=createContext<Dispatch<SetStateAction<DirectoryNavigationState|null>>|null>(null);

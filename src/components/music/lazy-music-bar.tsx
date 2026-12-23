"use client";

import dynamic from "next/dynamic";

/** La música es del GM: los jugadores no bajan su código (T8). */
export const MusicBar = dynamic(() => import("./music-bar").then((module) => module.MusicBar));

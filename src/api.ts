import { invoke } from "@tauri-apps/api/core";

import type { Demo, DemoEvent, DemoFilter, GameSummary, SortKey } from "./demo";

export async function getDemosInDirectory(
  dirPath: string,
  sortKey: SortKey,
  reverse: boolean,
  filters: DemoFilter[]
) {
  return invoke<Demo[]>("get_demos_in_directory", {
    dirPath,
    sortKey,
    reverse,
    filters,
  });
}

export async function setDemoEvents(demoPath: string, newEvents: DemoEvent[]) {
  return invoke<void>("set_demo_events", {
    demoPath,
    newEvents,
  });
}

export async function setDemoTags(demoPath: string, newTags: string[]) {
  return invoke<void>("set_demo_tags", {
    demoPath,
    newTags,
  });
}

export async function deleteDemo(demoPath: string, trash: boolean) {
  return invoke<void>("delete_demo", {
    demoPath,
    trash,
  });
}

export async function renameDemo(demoPath: string, newPath: string) {
  return invoke<void>("rename_demo", {
    demoPath,
    newPath,
  });
}

export async function getDemo(demoPath: string) {
  return invoke<Demo>("get_demo", {
    demoPath,
  });
}

export async function getDemoDetails(demoPath: string) {
  return invoke<GameSummary>("get_demo_details", {
    demoPath,
  });
}

export async function getKnownEvents() {
  return invoke<string[]>("get_known_events");
}

export async function getKnownDemoNames() {
  return invoke<string[]>("get_known_demo_names");
}

export async function getKnownMaps() {
  return invoke<string[]>("get_known_maps");
}

export async function getKnownPlayers() {
  return invoke<string[]>("get_known_players");
}

export async function getKnownTags() {
  return invoke<string[]>("get_known_tags");
}

export async function getTf2Dir() {
  return invoke<string>("get_tf2_dir");
}

/**
 * Where the RCON password (and port) comes from: either the values set
 * manually in Settings, or a TF2 config file that DemoMan re-reads for
 * every connection, taking `hostport` and `rcon_password` from it.
 */
export type RconSource =
  | { type: "manual"; password: string; port: number }
  | { type: "configFile"; path: string };

export type RconConfigValues = {
  hostport: number;
  rconPassword: string;
};

export async function sendRconCommand(command: string, source: RconSource) {
  return invoke<string>("send_rcon_command", { command, source });
}

/**
 * Reads a TF2 config file and returns the `hostport` and `rcon_password`
 * values found in it. Throws a string describing the problem if the file
 * cannot be read or does not contain both values.
 */
export async function readRconConfig(path: string) {
  return invoke<RconConfigValues>("read_rcon_config", { path });
}

export async function getFileArgument() {
  return invoke<string | null>("get_file_argument");
}

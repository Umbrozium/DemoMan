import { useMemo } from "react";

import type { RconSource } from "@/api";
import useStore from "@/hooks/useStore";

/**
 * Builds the {@link RconSource} for the current Settings values: the manual
 * password/port, or the selected TF2 config file to read `hostport` and
 * `rcon_password` from.
 */
export default function useRconSource(): RconSource {
  const [mode] = useStore("rconSourceMode");
  const [password] = useStore("rconPassword");
  const [port] = useStore("rconPort");
  const [configPath] = useStore("rconConfigPath");

  return useMemo<RconSource>(
    () =>
      mode === "configFile"
        ? { type: "configFile", path: configPath }
        : { type: "manual", password, port },
    [mode, password, port, configPath]
  );
}

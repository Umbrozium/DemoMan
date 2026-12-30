import { join } from "@tauri-apps/api/path";
import { open as openFilePicker } from "@tauri-apps/plugin-dialog";
import * as log from "@tauri-apps/plugin-log";

import { useCallback, useEffect, useState } from "react";

import {
  Alert,
  Button,
  Container,
  Divider,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconCircleCheck,
  IconFileSearch,
  IconFolderOpen,
  IconRefresh,
} from "@tabler/icons-react";

import { HeaderPortal } from "@/AppShell";
import { getTf2Dir, type RconConfigValues, readRconConfig } from "@/api";
import useStore from "@/hooks/useStore";
import type { RconSourceMode } from "@/store";
import BooleanSetting from "./BooleanSetting";
import DemoDirsSetting from "./DemoDirsSetting";

import classes from "./settings.module.css";

export default function SettingsView() {
  const [rconPassword, setRconPassword] = useStore("rconPassword");
  const [rconPort, setRconPort] = useStore("rconPort");
  const [rconSourceMode, setRconSourceMode] = useStore("rconSourceMode");
  const [rconConfigPath, setRconConfigPath] = useStore("rconConfigPath");

  const [configValues, setConfigValues] = useState<RconConfigValues | null>(
    null
  );
  const [configError, setConfigError] = useState<string | null>(null);

  function generatePassword() {
    setRconPassword(btoa(Math.random().toString()).substring(10, 20));
  }

  const refreshConfigPreview = useCallback(async (path: string) => {
    if (path.trim() === "") {
      setConfigValues(null);
      setConfigError(null);
      return;
    }
    try {
      setConfigValues(await readRconConfig(path));
      setConfigError(null);
    } catch (error) {
      setConfigValues(null);
      setConfigError(String(error));
    }
  }, []);

  useEffect(() => {
    if (rconSourceMode === "configFile") {
      void refreshConfigPreview(rconConfigPath);
    }
  }, [rconSourceMode, rconConfigPath, refreshConfigPreview]);

  async function pickConfigFile() {
    let defaultPath = rconConfigPath === "" ? undefined : rconConfigPath;
    if (defaultPath === undefined) {
      try {
        defaultPath = await join(await getTf2Dir(), "tf", "cfg");
      } catch {
        defaultPath = undefined;
      }
    }

    try {
      const selectedPath = await openFilePicker({
        directory: false,
        multiple: false,
        title: "Select TF2 config file",
        defaultPath,
        filters: [
          { name: "Source config files", extensions: ["cfg"] },
          { name: "All files", extensions: ["*"] },
        ],
      });

      if (typeof selectedPath === "string" && selectedPath !== "") {
        // Don't set the path if the user cancelled the dialog
        setRconConfigPath(selectedPath);
      }
    } catch (error) {
      log.error(`An error occurred in openFilePicker: ${error}`);
    }
  }

  return (
    <>
      <HeaderPortal
        center={
          <Text
            fw={500}
            size="lg"
            style={{
              cursor: "default",
            }}
          >
            Settings
          </Text>
        }
      />
      <div style={{ height: "100%", overflowY: "auto" }}>
        <Container size="xs" pt="md">
          <Stack>
            <div className={classes.setting}>
              <Text className={classes.label}>RCON source</Text>
              <SegmentedControl
                value={rconSourceMode}
                onChange={(value) => setRconSourceMode(value as RconSourceMode)}
                data={[
                  { label: "Manual", value: "manual" },
                  { label: "Config file", value: "configFile" },
                ]}
              />
              <Text c="dimmed">
                {rconSourceMode === "manual"
                  ? "Set the RCON password and port yourself, and add them to TF2's launch options."
                  : "Read the port and password from a TF2 config file instead. DemoMan re-reads the file for every connection, so editing the config is all it takes to change them."}
              </Text>
            </div>
            {rconSourceMode === "manual" ? (
              <>
                <Group align="end" className={classes.rconPasswordRow}>
                  <TextInput
                    label="RCON password"
                    description="Set or generate your own RCON password"
                    placeholder="RCON password"
                    value={rconPassword}
                    onChange={(e) => setRconPassword(e.currentTarget.value)}
                    type="text"
                    className={classes.rconPasswordInput}
                  />
                  <Tooltip label="Generate random password">
                    <Button
                      variant="default"
                      onClick={generatePassword}
                      leftSection={<IconRefresh size={16} />}
                    >
                      Generate
                    </Button>
                  </Tooltip>
                </Group>
                <NumberInput
                  label="RCON port"
                  description="The port TF2 listens on (the +hostport launch option)"
                  placeholder="27969"
                  value={rconPort}
                  onChange={(value) => {
                    if (typeof value === "number") {
                      setRconPort(value);
                    }
                  }}
                  min={1}
                  max={65535}
                  clampBehavior="strict"
                />
              </>
            ) : (
              <Stack>
                <Group align="end" className={classes.rconConfigRow}>
                  <TextInput
                    label="RCON config file"
                    description="Config file containing hostport and rcon_password, e.g. tf/cfg/autoexec.cfg"
                    placeholder="Select a config file"
                    value={rconConfigPath}
                    onChange={(e) => setRconConfigPath(e.currentTarget.value)}
                    type="text"
                    className={classes.rconConfigInput}
                  />
                  <Button
                    variant="default"
                    onClick={() => void pickConfigFile()}
                    leftSection={<IconFolderOpen size={16} />}
                  >
                    Browse...
                  </Button>
                </Group>
                {configError !== null && (
                  <Alert
                    icon={<IconAlertCircle size={16} />}
                    title="Could not read config file"
                    color="red"
                  >
                    {configError}
                  </Alert>
                )}
                {configValues !== null && (
                  <Alert
                    icon={<IconCircleCheck size={16} />}
                    title="Config file OK"
                    color="green"
                  >
                    Found hostport {configValues.hostport} and an{" "}
                    {configValues.rconPassword.length}-character rcon_password.
                  </Alert>
                )}
                {rconConfigPath.trim() !== "" && (
                  <Group>
                    <Button
                      variant="default"
                      onClick={() => void refreshConfigPreview(rconConfigPath)}
                      leftSection={<IconFileSearch size={16} />}
                    >
                      Re-read config file
                    </Button>
                  </Group>
                )}
              </Stack>
            )}
            <BooleanSetting
              name="Skip trash"
              description="Delete demos permanently instead of moving them to trash"
              storeKey="skipTrash"
            />
            <Divider mt="md" />
            <DemoDirsSetting />
            {import.meta.env.DEV && (
              /* Dev-only settings */
              <>
                <Divider label="Dev-only settings" variant="dashed" />
                <BooleanSetting
                  name="Enable location overlay"
                  storeKey="enableLocationOverlay"
                />
              </>
            )}
          </Stack>
        </Container>
      </div>
    </>
  );
}

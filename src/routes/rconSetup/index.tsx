import { openUrl } from "@tauri-apps/plugin-opener";

import { useState } from "react";

import {
  Alert,
  Button,
  Center,
  Group,
  Paper,
  Stack,
  Text,
} from "@mantine/core";
import { IconAlertCircle, IconCircleCheck } from "@tabler/icons-react";

import { HeaderPortal } from "@/AppShell";
import { sendRconCommand } from "@/api";
import { AsyncButton, AsyncCopyButton } from "@/components";
import useRconSource from "@/hooks/useRconSource";
import useStore from "@/hooks/useStore";

export default function RconSetup() {
  const [rconSourceMode] = useStore("rconSourceMode");
  const [rconPassword] = useStore("rconPassword");
  const [rconPort] = useStore("rconPort");
  const [rconConfigPath] = useStore("rconConfigPath");
  const rconSource = useRconSource();

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isConfigFileMode = rconSourceMode === "configFile";
  const launchFlags = `-usercon +rcon_password ${rconPassword} +ip 0.0.0.0 +hostport ${rconPort} +net_start`;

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
            Set up RCON
          </Text>
        }
      />
      <Center style={{ height: "100%" }}>
        <Stack>
          {isConfigFileMode ? (
            <>
              <div>
                DemoMan reads the port and password from this config file:
              </div>
              <Paper
                withBorder
                p="xs"
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontFamily: "var(--mantine-font-family-monospace)",
                  gap: 8,
                }}
              >
                <Text
                  style={{
                    userSelect: "text",
                    WebkitUserSelect: "text",
                  }}
                >
                  {rconConfigPath.trim() === ""
                    ? "(no config file selected yet — pick one in Settings)"
                    : rconConfigPath}
                </Text>
              </Paper>
              <div>
                Make sure TF2 executes this config (for example by naming it{" "}
                <code>autoexec.cfg</code> or adding{" "}
                <code>+exec &lt;your config&gt;</code> to your launch options),
                and that it contains <code>hostport</code> and{" "}
                <code>rcon_password</code> lines.
              </div>
            </>
          ) : (
            <>
              <div>Add this to your launch options:</div>
              <Paper
                withBorder
                p="xs"
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontFamily: "var(--mantine-font-family-monospace)",
                  gap: 8,
                }}
              >
                <Text
                  style={{
                    userSelect: "text",
                    WebkitUserSelect: "text",
                  }}
                >
                  {launchFlags}
                </Text>
                <AsyncCopyButton text={launchFlags} />
              </Paper>
            </>
          )}
          <Group>
            <Button onClick={() => openUrl("steam://gameproperties/440")}>
              Open TF2 properties
            </Button>
            <AsyncButton
              onClick={async () => {
                let response: string;
                try {
                  response = await sendRconCommand("echo test", rconSource);
                } catch (error) {
                  setError(`Failed to send RCON command. Reason: ${error}`);
                  setSuccess(false);
                  return;
                }
                if (response.trim() === "test") {
                  setError(null);
                  setSuccess(true);
                } else {
                  setError(`Unexpected RCON response: "${response}"`);
                  setSuccess(false);
                }
              }}
            >
              Test connection
            </AsyncButton>
          </Group>
          {error !== null && (
            <Alert
              icon={<IconAlertCircle size={16} />}
              title="Error"
              color="red"
            >
              {error}
              <br />
              {isConfigFileMode
                ? "Make sure TF2 is running and has executed the selected config file."
                : "Make sure TF2 is running and has the correct launch options set."}
            </Alert>
          )}
          {success && (
            <Alert icon={<IconCircleCheck size={16} />} title="Success!">
              Connection established.
            </Alert>
          )}
        </Stack>
      </Center>
    </>
  );
}

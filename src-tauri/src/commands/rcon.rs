use serde::{Deserialize, Serialize};

/// Port used in manual mode when none is specified. This matches the old
/// hard-coded port, so existing manual setups keep working unchanged.
pub const DEFAULT_RCON_PORT: u16 = 27969;

fn default_rcon_port() -> u16 {
    DEFAULT_RCON_PORT
}

/// Where the RCON password (and port) should come from.
///
/// Sent from the frontend as a tagged object, e.g.
/// `{"type": "manual", "password": "...", "port": 27969}` or
/// `{"type": "configFile", "path": "C:/.../autoexec.cfg"}`.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum RconSource {
    Manual {
        password: String,
        #[serde(default = "default_rcon_port")]
        port: u16,
    },
    ConfigFile {
        path: String,
    },
}

/// The values extracted from a TF2 config file.
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RconConfig {
    pub hostport: u16,
    pub rcon_password: String,
}

impl RconSource {
    /// Resolves the source to the concrete `(port, password)` to connect with.
    ///
    /// A config file is re-read on every call, so edits to the file (followed
    /// by TF2 re-executing it) are picked up without changing any settings.
    fn resolve(&self) -> Result<(u16, String), String> {
        match self {
            RconSource::Manual { password, port } => {
                if *port == 0 {
                    return Err("RCON port must be between 1 and 65535".to_owned());
                }
                Ok((*port, password.clone()))
            }
            RconSource::ConfigFile { path } => {
                if path.trim().is_empty() {
                    return Err(
                        "No RCON config file selected. Pick one in Settings, or switch the RCON source to Manual."
                            .to_owned(),
                    );
                }
                let config = read_and_parse_rcon_config_file(path)?;
                Ok((config.hostport, config.rcon_password))
            }
        }
    }
}

/// Reads and parses the RCON config file at `path`.
fn read_and_parse_rcon_config_file(path: &str) -> Result<RconConfig, String> {
    let bytes = std::fs::read(path)
        .map_err(|error| format!("Failed to read RCON config file \"{path}\": {error}"))?;
    // Config files are normally ASCII, but decode lossily rather than failing
    // outright on a stray non-UTF-8 byte.
    let contents = String::from_utf8_lossy(&bytes);
    parse_rcon_config_contents(&contents)
}

/// Parses `hostport` and `rcon_password` out of TF2 config file contents.
///
/// TF2 configs are plain text, one console command per line, e.g.
/// ```text
/// hostport 27015
/// rcon_password "my secret password"
/// ```
/// Parsing rules, mirroring how Source executes the file:
/// - command names are case-insensitive and may optionally be quoted
/// - values may be quoted with double quotes (quotes are stripped, and a
///   quoted password may contain spaces, `//` and `;`)
/// - `//` outside quotes starts a comment, so commented-out lines are ignored
/// - commands may be separated by `;` on the same line
/// - if a command appears multiple times, the last occurrence wins
pub fn parse_rcon_config_contents(contents: &str) -> Result<RconConfig, String> {
    let mut hostport: Option<u16> = None;
    let mut rcon_password: Option<String> = None;

    for line in contents.lines() {
        for statement in split_statements(line) {
            let tokens = tokenize_statement(&statement);
            if tokens.len() < 2 {
                continue;
            }

            match tokens[0].to_ascii_lowercase().as_str() {
                command @ "hostport" => {
                    let raw_port = &tokens[1];
                    let port: u16 = raw_port.parse().map_err(|_| {
                        format!(
                            "Invalid {command} value \"{raw_port}\" in RCON config file: \
                             expected a port number between 1 and 65535"
                        )
                    })?;
                    if port == 0 {
                        return Err("Invalid hostport value \"0\" in RCON config file: \
                             expected a port number between 1 and 65535"
                            .to_owned());
                    }
                    hostport = Some(port);
                }
                "rcon_password" => {
                    // Join any further tokens so an unquoted password containing
                    // spaces still parses; a quoted password is a single token
                    // already and is unaffected by the join.
                    rcon_password = Some(tokens[1..].join(" "));
                }
                _ => {}
            }
        }
    }

    let hostport = hostport.ok_or_else(|| "No hostport found in RCON config file".to_owned())?;
    let rcon_password = rcon_password
        .filter(|password| !password.is_empty())
        .ok_or_else(|| "No rcon_password found in RCON config file".to_owned())?;

    Ok(RconConfig {
        hostport,
        rcon_password,
    })
}

/// Splits a config line into statements on `;` characters that appear outside
/// double quotes. A `//` outside quotes starts a comment and ends the line.
fn split_statements(line: &str) -> Vec<String> {
    let mut statements = vec![String::new()];
    let mut in_quotes = false;
    let mut chars = line.chars().peekable();

    while let Some(c) = chars.next() {
        if in_quotes {
            if let Some(current) = statements.last_mut() {
                current.push(c);
            }
            if c == '\\' {
                // An escaped character (e.g. \") does not end the quoted string.
                if let Some(escaped) = chars.next() {
                    if let Some(current) = statements.last_mut() {
                        current.push(escaped);
                    }
                }
            } else if c == '"' {
                in_quotes = false;
            }
        } else {
            match c {
                '"' => {
                    in_quotes = true;
                    if let Some(current) = statements.last_mut() {
                        current.push(c);
                    }
                }
                '/' if chars.peek() == Some(&'/') => break,
                ';' => statements.push(String::new()),
                _ => {
                    if let Some(current) = statements.last_mut() {
                        current.push(c);
                    }
                }
            }
        }
    }

    statements
}

/// Tokenizes one config statement on whitespace, treating double-quoted
/// sections as a single token with the quotes removed. `\"` inside quotes
/// becomes a literal `"` and `\\` becomes a literal `\`.
fn tokenize_statement(statement: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    // True once a token has started, even if it is an empty quoted string ("").
    let mut token_started = false;
    let mut in_quotes = false;
    let mut chars = statement.chars();

    while let Some(c) = chars.next() {
        if in_quotes {
            match c {
                '"' => in_quotes = false,
                '\\' => match chars.next() {
                    Some(escaped @ ('"' | '\\')) => current.push(escaped),
                    Some(other) => {
                        current.push('\\');
                        current.push(other);
                    }
                    None => current.push('\\'),
                },
                _ => current.push(c),
            }
        } else {
            match c {
                '"' => {
                    in_quotes = true;
                    token_started = true;
                }
                c if c.is_whitespace() => {
                    if token_started {
                        tokens.push(std::mem::take(&mut current));
                        token_started = false;
                    }
                }
                _ => {
                    current.push(c);
                    token_started = true;
                }
            }
        }
    }

    if token_started {
        tokens.push(current);
    }

    tokens
}

#[tauri::command]
pub async fn send_rcon_command(command: String, source: RconSource) -> Result<String, String> {
    let (port, password) = source.resolve()?;

    rcon::Connection::builder()
        .connect(format!("localhost:{port}"), &password)
        .await
        .map_err(|error| error.to_string())?
        .cmd(&command)
        .await
        .map_err(|error| error.to_string())
}

/// Reads the given TF2 config file and returns the `hostport`/`rcon_password`
/// values found in it. Used to validate and preview a config file in Settings.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // Tauri command arguments are passed by value
pub fn read_rcon_config(path: String) -> Result<RconConfig, String> {
    read_and_parse_rcon_config_file(&path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(contents: &str) -> RconConfig {
        parse_rcon_config_contents(contents).expect("config should parse")
    }

    #[test]
    fn plain_unquoted_values() {
        let config = parse("hostport 27015\nrcon_password secret\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn quoted_password_with_spaces() {
        let config = parse("hostport 27015\nrcon_password \"my secret password\"\n");
        assert_eq!(config.rcon_password, "my secret password");
    }

    #[test]
    fn quoted_port_and_quoted_command() {
        let config = parse("\"hostport\" \"27015\"\nrcon_password \"secret\"\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn command_names_are_case_insensitive() {
        let config = parse("HOSTPORT 27015\nRcon_Password secret\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn commented_out_lines_are_ignored() {
        let config = parse(
            "hostport 27015\n\
             rcon_password secret\n\
             // hostport 9999\n\
             //rcon_password wrong\n",
        );
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn trailing_comments_are_ignored() {
        let config = parse("hostport 27015 // listen here\nrcon_password secret // shh\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn slashes_inside_quoted_password_are_kept() {
        let config = parse("hostport 27015\nrcon_password \"a//b;c\"\n");
        assert_eq!(config.rcon_password, "a//b;c");
    }

    #[test]
    fn last_occurrence_wins() {
        let config =
            parse("hostport 1111\nhostport 2222\nrcon_password first\nrcon_password second\n");
        assert_eq!(config.hostport, 2222);
        assert_eq!(config.rcon_password, "second");
    }

    #[test]
    fn multiple_commands_on_one_line() {
        let config = parse("hostport 27015; rcon_password \"secret\"\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn crlf_tabs_and_extra_whitespace() {
        let config = parse("\t hostport\t27015 \r\n  rcon_password   secret\r\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn unrelated_commands_are_ignored() {
        let config =
            parse("hostname \"My Server\"\nhostport 27015\nsv_cheats 0\nrcon_password secret\n");
        assert_eq!(config.hostport, 27015);
        assert_eq!(config.rcon_password, "secret");
    }

    #[test]
    fn missing_hostport_is_an_error() {
        let error = parse_rcon_config_contents("rcon_password secret\n").unwrap_err();
        assert!(error.contains("hostport"), "unexpected error: {error}");
    }

    #[test]
    fn missing_password_is_an_error() {
        let error = parse_rcon_config_contents("hostport 27015\n").unwrap_err();
        assert!(error.contains("rcon_password"), "unexpected error: {error}");
    }

    #[test]
    fn empty_quoted_password_is_an_error() {
        let error = parse_rcon_config_contents("hostport 27015\nrcon_password \"\"\n").unwrap_err();
        assert!(error.contains("rcon_password"), "unexpected error: {error}");
    }

    #[test]
    fn invalid_port_is_an_error() {
        let error =
            parse_rcon_config_contents("hostport notaport\nrcon_password secret\n").unwrap_err();
        assert!(error.contains("hostport"), "unexpected error: {error}");
    }

    #[test]
    fn out_of_range_port_is_an_error() {
        let error =
            parse_rcon_config_contents("hostport 99999\nrcon_password secret\n").unwrap_err();
        assert!(error.contains("hostport"), "unexpected error: {error}");
    }

    #[test]
    fn manual_source_uses_given_port_and_password() {
        let source = RconSource::Manual {
            password: "secret".to_owned(),
            port: 12345,
        };
        assert_eq!(source.resolve(), Ok((12345, "secret".to_owned())));
    }

    #[test]
    fn manual_source_defaults_to_old_port() {
        let source: RconSource = serde_json::from_value(serde_json::json!({
            "type": "manual",
            "password": "secret",
        }))
        .expect("manual source without port should deserialize");
        assert_eq!(
            source.resolve(),
            Ok((DEFAULT_RCON_PORT, "secret".to_owned()))
        );
    }

    #[test]
    fn config_file_source_deserializes() {
        let source: RconSource = serde_json::from_value(serde_json::json!({
            "type": "configFile",
            "path": "autoexec.cfg",
        }))
        .expect("config file source should deserialize");
        assert_eq!(
            source,
            RconSource::ConfigFile {
                path: "autoexec.cfg".to_owned()
            }
        );
    }
}

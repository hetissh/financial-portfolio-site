# Edit the portfolio with an agent (MCP)

The admin server is also an MCP server. Once an admin approves it, an agent such as Claude,
Antigravity or Cursor can read and change notes and the homepage when you ask it to.

How it works inside is described in [architecture](architecture.md#agents-mcp-server). Setting
it up on Cloudflare is in [release](release.md).

## Address

| Where | Address |
| --- | --- |
| Your computer | `http://127.0.0.1:3000/mcp/`, while the local admin is running |
| Deployed site | `<ADMIN_ORIGIN>/mcp/` |

**Admin management → Agents** shows the exact address with a Copy button.

An agent that runs on your computer can use either address. A hosted agent, such as claude.ai,
can only use the deployed one, because it cannot reach `127.0.0.1`.

## Connect an agent

1. Start the local admin from `web/` with `npm run admin`, unless you use the deployed site.
2. Add the address to the agent, using the steps for your agent below.
3. Start the sign-in from the agent. A browser page opens.
4. Sign in as a portfolio admin. On the local admin you then land on the overview: choose
   **Review request**.
5. Check the agent's name and the address you will return to, then choose **Allow**.
   Allow it only if you started this yourself, because agents choose their own names.
6. If the browser shows a code, paste it into the agent within two minutes.

Only the two admin accounts can approve an agent. Signing in is not enough: the agent is
connected only after **Allow**.

### Antigravity CLI

```sh
agy mcp add --type http portfolio http://127.0.0.1:3000/mcp
```

Run `agy`, type `/mcp`, select **portfolio** and sign in. This one shows a code to paste.

Antigravity inside T3 Code keeps its sign-ins in a separate folder, so it does not share the
one from `agy` and is refused as "Unauthorized". There is no supported way to sign in there yet.

### Claude Code

```sh
claude mcp add --scope user --transport http portfolio http://127.0.0.1:3000/mcp/
```

Run `claude`, type `/mcp`, select **portfolio** and sign in.

### Gemini CLI

```sh
gemini mcp add --scope user --transport http portfolio http://127.0.0.1:3000/mcp
```

Run `gemini` and type `/mcp auth portfolio`.

### Cursor and others

Add an HTTP (Streamable HTTP) MCP server with the address above. In Cursor's `mcp.json`:

```json
{
  "mcpServers": {
    "portfolio": { "url": "http://127.0.0.1:3000/mcp/" }
  }
}
```

The agent must support OAuth sign-in and return to an HTTPS address, a local address
(`localhost`, `127.0.0.1`) or a Cursor, VS Code, Windsurf or Claude app link. There are no API
keys or passwords to paste into its settings.

As of 27 December 2026, Antigravity CLI and the official MCP client used by the browser tests
have connected. Claude Code, Gemini CLI, Cursor and claude.ai have not been tried.

## What to ask

- "List my portfolio notes."
- "Create a draft note called Bank margins with two sections, Thesis and Risks."
- "In Bank margins, rewrite the Risks section as three bullet points."
- "Publish the Bank margins note."
- "Change my homepage introduction to …"

New notes are private drafts unless you ask otherwise. On the deployed site a published note is
public straight away, so read a draft in the admin before asking to publish it.

## What an agent can do

| Tool | What it does |
| --- | --- |
| `get_overview` | Release checks and note counts |
| `get_profile`, `update_profile` | Read and change homepage text, contact details and certifications |
| `list_notes`, `get_note` | Read notes, including drafts |
| `create_note` | Add a note |
| `update_note`, `update_note_section` | Change a note or one section, including publishing |
| `trash_note` | Move a note to the trash; there is no restore tool |
| `reorder_notes` | Set the notebook order |
| `set_home_page` | Choose up to three home page notes |

An agent cannot upload images, workbooks or PDFs, change admin accounts or sign-in, or manage the
LinkedIn connection. Publishing a note that has **Post to LinkedIn** ticked does post it, exactly
as in the admin.

Article text is written as Markdown: paragraphs, `###` and `####` headings, lists, bold, italic
and links. Tables, code, quotes and images are refused with a message.

Every change passes the same checks as the admin. If someone changed the note since the agent
read it, the change is refused and the agent must read it again.

## Disconnect an agent

In **Admin management → Agents**, choose **Disconnect**. It loses access immediately. Either
admin can disconnect any agent. An agent is also disconnected when:

- it has not been used for 30 days
- the admin who approved it is disabled, or changes their password or email
- that admin is renamed, on the deployed site

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Unauthorized", or the agent asks to sign in again | Sign in again from the agent and choose **Allow** |
| "No agent is waiting" | The request timed out after ten minutes. Start the sign-in again from the agent |
| The code is refused | Codes last two minutes and work once. Start the sign-in again |
| "This agent is not registered here" | Remove the server in the agent and add it again |
| "Invalid admin host" | Use the address from the Agents card. `localhost` and `127.0.0.1` count as different addresses when `ADMIN_ORIGIN` is set |
| The connection fails completely | Check that the admin is running, and that a hosted agent uses the deployed address |
| "Connected agents could not be loaded" | The deployed database needs `0005_mcp_agents.sql`. See [release](release.md) |

## Try it without touching real content

From `web/`, run the local admin on a copy of the content:

```sh
cp -R src/content /tmp/portfolio-content
PORTFOLIO_CONTENT_DIR=/tmp/portfolio-content \
PORTFOLIO_ADMIN_TEST_PUBLIC=/tmp/portfolio-content/public \
npm run admin
```

Your admin accounts are the real ones. Only the content is a copy.

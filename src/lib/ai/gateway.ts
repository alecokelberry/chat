// The headers every NVIDIA call sends the Cloudflare AI Gateway. The token
// authorizes the call; the second keeps the gateway's log to metadata (tokens,
// model, status, cost, time, errors), never the messages, images or files, so
// deleting a chat leaves no copy behind.
export function gatewayHeaders(token: string) {
  return {
    "cf-aig-authorization": `Bearer ${token}`,
    "cf-aig-collect-log-payload": "false",
  }
}

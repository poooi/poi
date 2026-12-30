# Offering plugin data to MCP clients

poi can run a local [MCP](https://modelcontextprotocol.io) server so AI assistants on the same
computer can read the player's data. A plugin can add its own data by exporting `mcpData` from
its main module. Nothing is shared unless a plugin exports it.

```js
export const mcpData = {
  recipes: {
    description: 'Equipment that can be improved on a weekday. Each item: name, helpers.',
    inputSchema: {
      type: 'object',
      properties: { day: { type: 'integer', description: '0 = Sunday, JST' } },
      required: ['day'],
    },
    read: ({ day }) => listRecipes(day),
  },
}
```

| Field         | Meaning                                                                              |
| ------------- | ------------------------------------------------------------------------------------ |
| the key       | Source name: letters, digits, `_` and `-`, at most 64                                |
| `description` | Required. What the data is, its fields and units. At most 1,000 characters are used  |
| `inputSchema` | Optional JSON Schema of the arguments. poi shows it to clients but does not check it |
| `read(args)`  | Returns the data, or a promise of it                                                 |

Clients find sources with `list_plugin_data` and read them with `read_plugin_data`, once the user
turns on **Settings > Advanced > MCP server > Allow reading plugin data**.

## Rules

- **Only read.** `read` must not change anything. Above all it must never send a kcsapi request
  or touch the game page: automating the game breaks its terms of service and puts the player's
  account at risk.
- **Check `args`.** They come from the client as sent.
- **Leave out secrets and local paths:** tokens, account names for other services, file names.
  The message of an error you throw is also sent to the client.
- **Return plain JSON.** poi copies the answer with `JSON.stringify`, so a `Map`, a `Set` or a
  class instance loses its content.
- **Answer within 4 seconds**, without blocking: `read` runs in poi's main window.

## Large answers

Return the whole list; poi pages it. A list of objects, or a map of objects keyed by a numeric
id, reaches the client 50 items at a time, and the client can filter it by key, by field and by
text. poi calls `read` again for every page, so cache anything slow to build.

Older poi versions ignore `mcpData`, so a plugin can export it without checking the version.

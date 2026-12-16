// Why import-free: the community directory's indexer can vendor this file verbatim, so
// validate:plugin, install and the indexer reserve exactly the same names.

/** Publishers only Border's official catalog may use, plus every name starting with the product's name or command. */
export const RESERVED_PLUGIN_PUBLISHERS: readonly string[] = [
  'border-dev',
  'official',
  'anthropic',
  'openai',
  'github'
]
// Both spellings the product goes by: its name (border-team, border) and its command (border).
export const RESERVED_PLUGIN_PUBLISHER_PREFIXES: readonly string[] = ['border']

export function isReservedPluginPublisher(publisher: string): boolean {
  const name = publisher.toLowerCase()
  return (
    RESERVED_PLUGIN_PUBLISHER_PREFIXES.some((prefix) => name.startsWith(prefix)) ||
    RESERVED_PLUGIN_PUBLISHERS.includes(name)
  )
}

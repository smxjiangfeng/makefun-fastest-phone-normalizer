# fastest phone normalizer

make.fun bounty entry: read messy international phone numbers, one per line,
write each in E.164 form or `INVALID`.

Reads `/input/<id>.in`, writes `/output/<id>.out`, Node.js 22, no dependencies.

The seven steps of the bounty's rules are implemented literally: extension
recognition, noise removal, international prefix (`+`, `00`, `011`, naked trunk
zero, North American ten digits), a 46-entry calling-code table with each
country's trunk prefix and national-number lengths, then the length and leading
digit checks.

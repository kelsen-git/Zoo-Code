import { parse } from "shell-quote"
import { parseCommand } from "@roo/parse-command"

/**
 * Extract command patterns from a command string.
 * Returns at most 3 levels: base command, command + first argument, and command + first two arguments.
 * Stops at flags (-), paths (/\~), file extensions (.ext), or special characters (:).
 *
 * Uses parseCommand (heredoc- and unterminated-quote-aware) to split the input
 * into safe sub-commands before tokenizing with shell-quote, so that heredoc
 * bodies and multi-line opaque tokens are never fed raw to shell-quote.
 */
export function extractPatternsFromCommand(command: string): string[] {
	if (!command?.trim()) return []

	const patterns = new Set<string>()

	// Split into sub-commands using the heredoc- and quote-aware parser so that
	// constructs like heredocs or unterminated quotes are not broken up by
	// shell-quote's operator splitting.
	const { commands: subCommands } = parseCommand(command)

	for (const subCmd of subCommands) {
		extractPatternsFromSingleCommand(subCmd, patterns)
	}

	return Array.from(patterns).sort()
}

/**
 * Extract patterns from a single sub-command (no chaining operators) using
 * shell-quote for word tokenization. Called only after parseCommand has already
 * ensured the input is a safe, single-line sub-command.
 */
function extractPatternsFromSingleCommand(command: string, patterns: Set<string>): void {
	if (!command?.trim()) return

	// A sub-command that still contains a newline is a multi-line opaque token
	// (heredoc body, unterminated quote). shell-quote cannot safely tokenize it,
	// so extract only the leading word and stop.
	if (command.includes("\n")) {
		const firstWord = command.trim().split(/\s+/)[0]
		if (firstWord && !/^\d+$/.test(firstWord)) patterns.add(firstWord)
		return
	}

	try {
		const { masked, unmask } = maskBackslashEscapes(command)
		const parsed = parse(masked)
		const tokens = parsed.filter((t): t is string => typeof t === "string").map(unmask)
		extractFromTokens(tokens, patterns)
	} catch (error) {
		console.warn("Failed to parse command:", error)
		// Fallback: just extract the first word
		const firstWord = command.trim().split(/\s+/)[0]
		if (firstWord) patterns.add(firstWord)
	}
}

/**
 * Mask every literal backslash escape pair before handing text to shell-quote.
 * shell-quote applies POSIX escape semantics and strips `\` from words, which
 * mangles Windows paths (`D:\dir\file` becomes `D:dirfile`) in the extracted
 * patterns. Word tokenization needs no escape semantics, so each pair becomes
 * an opaque sentinel word restored verbatim after parsing. An escaped
 * metacharacter such as `\&` stays inside one word and cannot split it.
 */
function maskBackslashEscapes(command: string): { masked: string; unmask: (token: string) => string } {
	const pairs: string[] = []
	const masked = command.replace(/\\[\s\S]?/g, (pair) => {
		pairs.push(pair)
		return `\u0000B${pairs.length - 1}\u0000`
	})
	// Regex-free restore: the sentinel is `\u0000B<id>\u0000`, so the id starts
	// two chars after the opening NUL. A regex literal would trip no-control-regex.
	const unmask = (token: string): string => {
		if (!token.includes("\u0000")) {
			return token
		}
		let restored = ""
		for (let i = 0; i < token.length; i++) {
			if (token[i] !== "\u0000") {
				restored += token[i]
				continue
			}
			const end = token.indexOf("\u0000", i + 1)
			if (end === -1) {
				restored += token[i]
				continue
			}
			restored += pairs[Number(token.slice(i + 2, end))] ?? ""
			i = end
		}
		return restored
	}
	return { masked, unmask }
}

function extractFromTokens(tokens: string[], patterns: Set<string>): void {
	if (tokens.length === 0 || typeof tokens[0] !== "string") return

	const mainCmd = tokens[0]

	// Skip numeric commands like "0" from "0 total"
	if (/^\d+$/.test(mainCmd)) return

	patterns.add(mainCmd)

	// Breaking expressions that indicate we should stop looking for subcommands
	const breakingExps = [/^-/, /[\\/:.~ ]/]

	// Extract up to 3 levels maximum
	const maxLevels = Math.min(tokens.length, 3)

	for (let i = 1; i < maxLevels; i++) {
		const arg = tokens[i]

		if (typeof arg !== "string" || breakingExps.some((re) => re.test(arg))) break

		const pattern = tokens.slice(0, i + 1).join(" ")
		patterns.add(pattern.trim())
	}
}

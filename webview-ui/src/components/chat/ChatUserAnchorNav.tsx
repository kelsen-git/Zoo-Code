import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useAppTranslation } from "@src/i18n/TranslationContext"
import { cn } from "@src/lib/utils"

interface UserAnchor {
	/** Index of the user message inside the rendered message list. */
	index: number
	/** Timestamp of the user message (stable key). */
	ts: number
	/** One-line preview of the user message text. */
	text: string
}

interface ChatUserAnchorNavProps {
	anchors: UserAnchor[]
	/** Index into `anchors` of the message currently in view. */
	activeAnchor: number
	onJump: (anchorIndex: number) => void
}

// The dot column shows at most this many dots; longer conversations are
// reachable through the hover panel and the Alt+Up/Down shortcuts.
const MAX_VISIBLE_DOTS = 10

const ChatUserAnchorNav = ({ anchors, activeAnchor, onJump }: ChatUserAnchorNavProps) => {
	const { t } = useAppTranslation()
	const [open, setOpen] = useState(false)
	const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const activeItemRef = useRef<HTMLButtonElement>(null)

	const openPanel = useCallback(() => {
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current)
			closeTimerRef.current = null
		}
		setOpen(true)
	}, [])

	const closePanel = useCallback(() => {
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current)
		}
		// Small delay so moving the pointer between the dots and the panel
		// (or across items) does not flicker the panel closed.
		closeTimerRef.current = setTimeout(() => setOpen(false), 150)
	}, [])

	useEffect(() => {
		return () => {
			if (closeTimerRef.current) {
				clearTimeout(closeTimerRef.current)
			}
		}
	}, [])

	// Keep the active row visible inside the scrollable panel.
	useEffect(() => {
		if (open) {
			activeItemRef.current?.scrollIntoView({ block: "nearest" })
		}
	}, [open, activeAnchor])

	// Dot column: at most MAX_VISIBLE_DOTS dots. When there are more messages,
	// show a window centered on the current position.
	const dotWindow = useMemo(() => {
		if (anchors.length <= MAX_VISIBLE_DOTS) {
			return anchors.map((_, anchorIndex) => anchorIndex)
		}
		const start = Math.max(
			0,
			Math.min(activeAnchor - Math.floor(MAX_VISIBLE_DOTS / 2), anchors.length - MAX_VISIBLE_DOTS),
		)
		return Array.from({ length: MAX_VISIBLE_DOTS }, (_, offset) => start + offset)
	}, [anchors, activeAnchor])

	if (anchors.length === 0) {
		return null
	}

	const label = t("chat:userMessageNav")

	return (
		<div
			className="absolute inset-y-0 left-0 z-20 flex items-center"
			onPointerEnter={openPanel}
			onPointerLeave={closePanel}
			onFocus={openPanel}
			onBlur={closePanel}
			aria-label={label}
			data-testid="chat-user-anchor-nav">
			<div className="flex flex-col items-center gap-1.5 px-1 py-2">
				{dotWindow.map((anchorIndex) => {
					const anchor = anchors[anchorIndex]
					const isActive = anchorIndex === activeAnchor
					return (
						<button
							key={anchor.ts}
							type="button"
							title={anchor.text}
							aria-label={anchor.text}
							aria-current={isActive ? "true" : undefined}
							className={cn(
								"size-1.5 shrink-0 rounded-full border-none p-0 cursor-pointer transition-colors",
								isActive
									? "bg-vscode-focusBorder scale-125"
									: "bg-vscode-foreground/30 hover:bg-vscode-foreground/60",
							)}
							onClick={() => onJump(anchorIndex)}
						/>
					)
				})}
			</div>

			{open && (
				<div className="absolute left-3 top-1/2 -translate-y-1/2 w-64 max-h-80 overflow-y-auto rounded-md border border-vscode-editorHoverWidget-border bg-vscode-editorHoverWidget-background text-vscode-editorHoverWidget-foreground p-1 shadow-lg">
					{anchors.map((anchor, anchorIndex) => {
						const isActive = anchorIndex === activeAnchor
						return (
							<button
								key={anchor.ts}
								ref={isActive ? activeItemRef : undefined}
								type="button"
								className={cn(
									"block w-full text-left text-xs leading-5 px-2 py-1 rounded cursor-pointer truncate",
									isActive
										? "bg-vscode-list-activeSelectionBackground text-vscode-list-activeSelectionForeground"
										: "hover:bg-vscode-list-hoverBackground",
								)}
								onClick={() => onJump(anchorIndex)}>
								{anchor.text}
							</button>
						)
					})}
				</div>
			)}
		</div>
	)
}

export default ChatUserAnchorNav

import { XMarkMini } from "@medusajs/icons"
import { Badge, Label, Text } from "@medusajs/ui"
import { useId, useRef } from "react"
import { keywordList, limits } from "../../lib/fields"

export function Keywords({
  product,
  disabled,
  value,
  draft,
  onDraft,
  onChange,
}: {
  product: boolean
  disabled: boolean
  value: string
  draft: string
  onDraft: (text: string) => void
  onChange: (text: string) => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const keywords = keywordList(value)

  function commit(text: string) {
    if (text.trim()) onChange(keywordList(value + "," + text).join(", "))
    onDraft("")
  }

  function remove(keyword: string) {
    onChange(keywords.filter((word) => word !== keyword).join(", "))
    input.current?.focus()
  }

  const tooLong =
    keywordList(value + "," + draft).join(", ").length > limits.keywords
  return (
    <div className="flex min-w-0 flex-col gap-y-1.5">
      <Label weight="plus" htmlFor={id}>
        Additional keywords
      </Label>
      <div
        className="bg-ui-bg-field shadow-borders-base focus-within:shadow-borders-interactive-with-active flex min-h-8 cursor-text flex-wrap items-center gap-1 rounded-md px-2 py-1"
        onClick={(event) => {
          if (event.currentTarget === event.target) input.current?.focus()
        }}
      >
        {keywords.map((word) => (
          <Badge
            size="xsmall"
            className="min-w-0 max-w-full gap-x-1 pr-1"
            key={word}
          >
            <span className="min-w-0 truncate" title={word}>
              {word}
            </span>
            {!disabled && (
              <button
                type="button"
                aria-label={"Remove " + word}
                className="text-ui-fg-subtle hover:text-ui-fg-base focus-visible:shadow-borders-focus shrink-0 rounded-sm outline-hidden"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => remove(word)}
              >
                <XMarkMini />
              </button>
            )}
          </Badge>
        ))}
        <input
          ref={input}
          id={id}
          type="text"
          autoComplete="off"
          className="text-ui-fg-base placeholder:text-ui-fg-muted txt-compact-small min-w-0 flex-1 bg-transparent outline-hidden"
          style={{ flexBasis: keywords.length ? "4rem" : "8rem" }}
          placeholder={keywords.length ? undefined : "Add a keyword"}
          aria-describedby={id + "-help"}
          aria-invalid={tooLong}
          disabled={disabled}
          value={draft}
          onChange={(event) => {
            const text = event.currentTarget.value
            if (text.includes(",")) commit(text)
            else onDraft(text)
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text")
            if (!/[,\r\n]/.test(text)) return
            event.preventDefault()
            const { selectionStart, selectionEnd } = event.currentTarget
            commit(
              draft.slice(0, selectionStart ?? draft.length) +
                text +
                draft.slice(selectionEnd ?? draft.length)
            )
          }}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault()
              commit(draft)
            } else if (event.key === "Backspace" && !draft && keywords.length) {
              event.preventDefault()
              remove(keywords[keywords.length - 1])
            }
          }}
        />
      </div>
      <Text id={id + "-help"} size="xsmall" className="text-ui-fg-muted">
        {product && "Product tags are included automatically. "}
        Press Enter or comma to add a keyword.
      </Text>
      {tooLong && (
        <Text role="alert" size="small" className="text-ui-fg-error">
          Use at most {limits.keywords} characters in total.
        </Text>
      )}
    </div>
  )
}

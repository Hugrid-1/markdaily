// Pure block splitting for the live editor ("Динамика"). The note is
// partitioned into editable blocks: a blank line closes a block (the blank
// line itself stays at the end of the block it closes), a heading starts a
// new block, and code fences keep their content together. join() always
// restores the source byte-for-byte, so the editor can freely splice blocks
// without ever touching the note text.

const FENCE_PATTERN = /^\s{0,3}(```|~~~)/;
const HEADING_PATTERN = /^\s{0,3}#{1,6}\s/;

export function splitMarkdownBlocks(source: string): string[] {
  const lines = source.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  let fenceMarker = "";

  const flush = (): void => {
    if (current.length > 0) {
      blocks.push(current.join("\n"));
      current = [];
    }
  };

  for (const line of lines) {
    const fence = FENCE_PATTERN.exec(line);
    if (fence) {
      const marker = fence[1] ?? "```";
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      current.push(line);
      continue;
    }

    if (inFence) {
      current.push(line);
      continue;
    }

    if (line.trim() === "") {
      // Blank line closes the block but stays inside it (join is "\n").
      current.push(line);
      flush();
      continue;
    }

    if (HEADING_PATTERN.test(line)) {
      flush();
    }

    current.push(line);
  }

  flush();
  return blocks;
}

export function joinMarkdownBlocks(blocks: string[]): string {
  return blocks.join("\n");
}

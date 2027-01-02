/**
 * Notion writes pictures and files into a page's text as links that anyone
 * can open for a while. They are not part of what was written: settings
 * promise that they aren't sent to an AI, and nobody searches for them.
 */
export function withoutFiles(markdown: string): string {
  return markdown
    // File names may have brackets of their own, as in "photo (1).jpg".
    .replace(/!\[(?:\\.|[^\]\\])*\]\((?:[^()\s]|\([^()\s]*\))*\)/g, '')
    .replace(/<(file|video|audio|pdf)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<unknown\b[^>]*>/g, '');
}

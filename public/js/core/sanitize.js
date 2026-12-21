// Use this for resident descriptions and replies. Keep line breaks with CSS.
export function textBlock(value) {
    const paragraph = document.createElement('p');
    paragraph.textContent = value ?? '';
    return paragraph;
}

export function isImageIntent(prompt = '') {
  const lower = prompt.toLowerCase().trim();
  const technicalCodeKeywords = [
    'html',
    'css',
    'docker',
    'opencv',
    'tag',
    '<img>',
    'npm',
    'component',
    'code',
    'syntax',
    'optimize',
    'file size',
    'compression',
    'upload',
    'resizing function',
  ];

  if (technicalCodeKeywords.some((keyword) => lower.includes(keyword))) return false;

  return [
    'generate image',
    'generate an image',
    'generate a photo',
    'generate photo',
    'create image',
    'create an image',
    'create a picture',
    'create picture',
    'draw image',
    'draw an image',
    'draw a picture',
    'draw picture',
    'draw me',
    'paint a picture',
    'paint an image',
    'illustrate an image',
    'illustrate a picture',
    'render an image',
    'make an image of',
    'make a picture of',
    'visualize an image',
  ].some((trigger) => lower.includes(trigger));
}
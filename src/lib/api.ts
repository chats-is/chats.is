export const createSpeech = async (
  modelId: string,
  /** Omitted when the user has picked none — the model's own default applies. */
  voice: string | undefined,
  text: string
) => {
  const res = await fetch('/api/speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ modelId, voice, text })
  });

  if (!res.ok) {
    const result = await res.json();
    return { error: result.error };
  }

  const json = await res.json();
  return json as { audio: string };
};

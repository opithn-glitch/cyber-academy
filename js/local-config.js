/* Local-only configuration. This file is ignored by Git and must never be deployed. */
window.CYBER_LOCAL_CONFIG = Object.freeze({
  // أضف مفتاحاً أو أكثر من Google AI Studio هنا. المفاتيح القديمة كانت مرفوضة/مسربة وتم حذفها.
  geminiApiKeys: [],
  geminiApiKey: '',
  model: 'gemini-3.5-flash-lite',

  // بديل مجاني يعمل بدون مفتاح إذا لم تتوفر مفاتيح Gemini صالحة.
  // عطّله بقيمة false إذا أردت استخدام Gemini فقط.
  freeFallback: true,
  freeModel: 'openai-fast'
});

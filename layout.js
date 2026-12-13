/**
 * איך נראה עמוד בספר?
 * @param {{text:string, image:string}} page  image ריק = אין תמונה
 * @returns {'text-only'|'image-top'|'full-image'}
 *   text-only  - טקסט על כל העמוד
 *   image-top  - תמונה בחצי העליון והטקסט מתחתיה
 *   full-image - תמונה גדולה, ומתחתיה כיתוב קצר ממורכז
 */
function chooseLayout(page) {
  // TODO(רועי): להחליט מתי תמונה מקבלת את רוב העמוד (למשל לפי אורך הטקסט)
  return page.image ? 'image-top' : 'text-only';
}

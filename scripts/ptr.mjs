/**
 * Carrega um arquivo do PTR que ele não expõe de outro jeito.
 * @param {string} path Caminho a partir de `src`
 */
export const importPTR = path => import(foundry.utils.getRoute(`systems/ptu/src/${path}`));

// Widget selections are evaluated only after metadata decryption. Keep these
// rules in step with the native folder picker, FavoritesStore and PlannerStore.
const validPath = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 &&
 !/[\\:\x00-\x1f\x7f]/.test(value) && value.split('/').every(part => part.trim() && !part.startsWith('.'));
const folder = value => value === '' || validPath(value);
const markdown = value => validPath(value) && /\.md$/i.test(value);
const list = (value, accepts) => Array.isArray(value) && value.length <= 512 && value.every(accepts);
const inside = (path, root) => root === '' || path.startsWith(root + '/');

export function validateWidgetScopes(scopes) {
 if (!scopes || !list(scopes.folders, folder) || !list(scopes.paths, markdown) ||
     scopes.favorites !== undefined && !validPath(scopes.favorites) ||
     scopes.planner !== undefined && (!scopes.planner || !folder(scopes.planner.folder) || !list(scopes.planner.excluded, validPath))) {
  throw Object.assign(Error('action-widget-scopes-invalid'), {code:'action-widget-scopes-invalid'});
 }
}

export function widgetScopeMatches(path, scopes) {
 if (!markdown(path) || /^(?:arcalink shared)(?:\/|$)/i.test(path)) return false;
 if (scopes.paths.includes(path) || scopes.folders.some(root => inside(path, root))) return true;
 if (scopes.planner && inside(path, scopes.planner.folder) && !inside(path, 'Архив задач') &&
     !scopes.planner.excluded.some(root => path === root || inside(path, root))) return true;
 if (scopes.favorites && inside(path, scopes.favorites)) {
  const parts = path.slice(scopes.favorites.length + 1).split('/');
  return (parts.length === 1 || parts.length === 2 && parts[0] !== 'Вложения') &&
   /^\d{4}-(?:0[1-9]|1[0-2])\.md$/.test(parts[parts.length - 1]);
 }
 return false;
}

// Document IDs may fold case or obscure the entire path. This prefilter never
// grants access. The caller verifies the decoded path against the exact scope.
export function widgetCandidateId(scopes) {
 const roots=[...scopes.folders];
 if(scopes.planner)roots.push(scopes.planner.folder);
 if(scopes.favorites)roots.push(scopes.favorites);
 const foldedRoots=roots.map(root=>root.toLowerCase());
 const exactIds=new Set(scopes.paths.map(path=>path.toLowerCase()));
 return id=>{
  if(id.startsWith('f:'))return true;
  const folded=(id.startsWith('/_')?id.slice(1):id).toLowerCase();
  return !id.includes(':')&&!id.startsWith('_')&&folded.endsWith('.md')&&
   (exactIds.has(folded)||foldedRoots.some(root=>root===''||folded.startsWith(root+'/')));
 };
}

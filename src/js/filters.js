/* Search and filters from the left panel. */

const filtersActive = () => !!(UI.search || UI.tagFilter || UI.circleFilter || UI.highlightedGroupId);

function itemMatches(item) {
  if (UI.tagFilter && !item.tags.includes(UI.tagFilter)) return false;
  if (UI.circleFilter && !item.circles.includes(UI.circleFilter)) return false;
  if (UI.highlightedGroupId && !(index.groupMembers.get(UI.highlightedGroupId) || new Set()).has(item.id)) return false;
  if (UI.search && item.name.toLowerCase().indexOf(UI.search.toLowerCase()) < 0) return false;
  return true;
}

/** Everyone above a matching person, so folded branches open to show the matches. */
function idsOpenedByFilters() {
  const opened = new Set();
  if (!filtersActive()) return opened;
  state.nodes.forEach(person => {
    if (!itemMatches(person)) return;
    let x = index.parentOf.get(person.id),
      steps = 0;
    while (x && !opened.has(x) && steps++ < MAX_TREE_DEPTH) {
      opened.add(x);
      x = index.parentOf.get(x);
    }
  });
  return opened;
}

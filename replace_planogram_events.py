
from pathlib import Path
import re
import shutil

# =========================================================
# CONFIGURATION
# =========================================================

JS_FILE = Path("static/js/merchandise.js")

CHUNK_MARKER = "CHUNK 7B — CONSOLIDATED PLANOGRAM EVENTS"


# =========================================================
# NEW INITIALIZE PLANOGRAM EVENTS FUNCTION
# =========================================================

NEW_FUNCTION = r'''
function initializePlanogramEvents() {

    const container = elements.planogramContainer;

    if (!container || container.dataset.planogramEvents) {
        return;
    }

    container.dataset.planogramEvents = "true";

    state.planogramBusy = false;
    state.dragging = null;

    // Refresh selected fixture.
    async function refreshPlanogram(fixtureId) {
        await loadPlanogram(fixtureId);
    }

    // Update shelf assignment.
    async function updateShelfAssignment(itemId, shelfId) {

        const fixtureId = state.selectedFixtureId;

        if (!fixtureId || !itemId) {
            throw new Error("Invalid fixture or planogram item.");
        }

        return api.postForm(
            utils.endpoint(
                urls.updateFixtureProduct,
                fixtureId,
                itemId
            ),
            {
                shelf_id: shelfId == null
                    ? "null"
                    : String(shelfId)
            }
        );
    }

    // Persist global fixture ordering.
    async function persistProductOrder() {

        const fixtureId = state.selectedFixtureId;
        const data = state.planogram;

        if (!fixtureId || !data) {
            throw new Error("Fixture planogram is unavailable.");
        }

        const layout = container.querySelector(
            "[data-planogram2d]"
        );

        if (!layout) {
            throw new Error("Fixture layout is unavailable.");
        }

        const elementsInOrder = [
            ...layout.querySelectorAll("[data-planogram-item]")
        ];

        const orderedIds = elementsInOrder.map(element =>
            Number(element.dataset.planogramItem)
        );

        const expectedIds = data.items.map(item =>
            Number(item.id)
        );

        if (
            orderedIds.length !== expectedIds.length ||
            new Set(orderedIds).size !== orderedIds.length ||
            orderedIds.some(id =>
                !Number.isInteger(id) ||
                !expectedIds.includes(id)
            )
        ) {
            throw new Error(
                "Displayed product order does not match the fixture planogram."
            );
        }

        const items = orderedIds.map((id, position) => ({
            id,
            position
        }));

        return api.post(
            utils.endpoint(
                urls.reorderFixtureProducts,
                fixtureId
            ),
            { items }
        );
    }

    // 1. Remove products.
    container.addEventListener("click", async event => {

        const button = event.target.closest(
            "[data-delete-planogram-item]"
        );

        if (
            !button ||
            !container.contains(button) ||
            button.disabled ||
            state.planogramBusy
        ) {
            return;
        }

        const fixtureId = state.selectedFixtureId;
        const itemId = button.dataset.deletePlanogramItem;

        if (!fixtureId || !itemId) {
            showSummaryMessage(
                "Invalid fixture or planogram product.",
                false
            );
            return;
        }

        if (!confirm(
            "Remove this product from the selected fixture?"
        )) {
            return;
        }

        const originalText = button.textContent;

        state.planogramBusy = true;
        button.disabled = true;
        button.textContent = "Removing...";

        try {

            await api.postForm(
                utils.endpoint(
                    urls.removeFixtureProduct,
                    fixtureId,
                    itemId
                ),
                {}
            );

            await refreshPlanogram(fixtureId);

            showSummaryMessage(
                "Planogram product removed successfully."
            );

        } catch (error) {

            console.error(error);

            button.disabled = false;
            button.textContent = originalText;

            showSummaryMessage(
                error.message || "Unable to remove product.",
                false
            );

        } finally {

            state.planogramBusy = false;

        }
    });

    // 2. Start dragging.
    container.addEventListener("dragstart", event => {

        const item = event.target.closest(
            "[data-planogram-item]"
        );

        if (
            !item ||
            !container.contains(item) ||
            state.planogramBusy
        ) {
            event.preventDefault();
            return;
        }

        state.dragging = {
            itemId: item.dataset.planogramItem,
            sourceShelf: item.dataset.shelfId || "",
            element: item,
            sourceParent: item.parentElement,
            sourceNextSibling: item.nextSibling
        };

        event.dataTransfer.effectAllowed = "move";

        event.dataTransfer.setData(
            "text/plain",
            item.dataset.planogramItem
        );

        item.classList.add("opacity-50");
    });

    // 3. Allow valid drop targets.
    container.addEventListener("dragover", event => {

        if (!state.dragging || state.planogramBusy) {
            return;
        }

        const target = event.target.closest(
            "[data-shelf-drop], " +
            "[data-planogram-item], " +
            "[data-unassigned-drop]"
        );

        if (!target || !container.contains(target)) {
            return;
        }

        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    });

    // 4. Handle product drops.
    container.addEventListener("drop", async event => {

        if (!state.dragging || state.planogramBusy) {
            return;
        }

        const dragged = state.dragging;
        const draggedElement = dragged.element;

        const targetItem = event.target.closest(
            "[data-planogram-item]"
        );

        const unassignedTarget = event.target.closest(
            "[data-unassigned-drop]"
        );

        const shelfTarget = event.target.closest(
            "[data-shelf-drop]"
        );

        if (
            !targetItem &&
            !unassignedTarget &&
            !shelfTarget
        ) {
            return;
        }

        event.preventDefault();

        const fixtureId = state.selectedFixtureId;

        if (!fixtureId) {
            state.dragging = null;
            return;
        }

        // Determine destination.
        let targetShelf = null;
        let targetItemId = null;

        if (unassignedTarget) {

            targetShelf = null;

        } else if (targetItem) {

            targetShelf = targetItem.dataset.shelfId || null;
            targetItemId = targetItem.dataset.planogramItem;

        } else if (shelfTarget) {

            targetShelf = shelfTarget.dataset.shelfDrop;

        }

        // Ignore dropping onto itself.
        if (
            targetItemId &&
            String(targetItemId) === String(dragged.itemId)
        ) {
            state.dragging = null;
            return;
        }

        // Identify destination container.
        let destinationContainer = null;

        if (targetItem) {

            destinationContainer = targetItem.closest(
                "[data-shelf-drop], [data-unassigned-list]"
            );

        } else if (unassignedTarget) {

            destinationContainer =
                unassignedTarget.querySelector(
                    "[data-unassigned-list]"
                ) || unassignedTarget;

        } else if (shelfTarget) {

            destinationContainer = shelfTarget;

        }

        if (
            !destinationContainer ||
            !container.contains(destinationContainer)
        ) {
            state.dragging = null;
            return;
        }

        const originalShelf = dragged.sourceShelf;

        const newShelf = targetShelf == null
            ? ""
            : String(targetShelf);

        const assignmentChanged =
            originalShelf !== newShelf;

        state.dragging = null;
        state.planogramBusy = true;

        draggedElement.classList.remove("opacity-50");

        let assignmentSaved = false;

        try {

            // Remove empty shelf placeholder.
            if (newShelf !== "") {

                destinationContainer
                    .querySelector("[data-empty-shelf]")
                    ?.remove();

            }

            // Insert into destination.
            if (targetItem) {

                destinationContainer.insertBefore(
                    draggedElement,
                    targetItem
                );

            } else {

                destinationContainer.appendChild(
                    draggedElement
                );

            }

            draggedElement.dataset.shelfId = newShelf;

            // Save shelf assignment first.
            if (assignmentChanged) {

                await updateShelfAssignment(
                    dragged.itemId,
                    newShelf === "" ? null : newShelf
                );

                assignmentSaved = true;

            }

            // Save complete global ordering.
            await persistProductOrder();

            // Reload authoritative database state.
            await refreshPlanogram(fixtureId);

            showSummaryMessage(
                "Planogram product order updated successfully."
            );

        } catch (error) {

            console.error(
                "Planogram drag-and-drop failed:",
                error
            );

            // Restore original DOM location.
            if (dragged.sourceParent) {

                if (
                    dragged.sourceNextSibling &&
                    dragged.sourceNextSibling.parentElement ===
                        dragged.sourceParent
                ) {

                    dragged.sourceParent.insertBefore(
                        draggedElement,
                        dragged.sourceNextSibling
                    );

                } else {

                    dragged.sourceParent.appendChild(
                        draggedElement
                    );

                }
            }

            draggedElement.dataset.shelfId = originalShelf;

            // Roll back shelf assignment if necessary.
            if (assignmentSaved) {

                try {

                    await updateShelfAssignment(
                        dragged.itemId,
                        originalShelf === ""
                            ? null
                            : originalShelf
                    );

                } catch (rollbackError) {

                    console.error(
                        "Shelf assignment rollback failed:",
                        rollbackError
                    );

                    showSummaryMessage(
                        "Rollback failed. Please reload the fixture.",
                        false
                    );

                    return;
                }
            }

            // Attempt to restore original global ordering.
            try {

                await persistProductOrder();

            } catch (rollbackError) {

                console.error(
                    "Ordering rollback failed:",
                    rollbackError
                );

            }

            showSummaryMessage(
                error.message || "Unable to update planogram.",
                false
            );

        } finally {

            state.planogramBusy = false;

        }
    });

    // 5. Clear dragging state.
    container.addEventListener("dragend", event => {

        const item = event.target.closest(
            "[data-planogram-item]"
        );

        item?.classList.remove("opacity-50");

        state.dragging = null;
    });

}
'''


# =========================================================
# FIND FUNCTION END
# =========================================================

def find_function_end(source, opening_brace):

    depth = 0
    quote = None
    escaped = False
    line_comment = False
    block_comment = False

    for index in range(opening_brace, len(source)):

        char = source[index]
        nxt = source[index + 1] if index + 1 < len(source) else ""

        if line_comment:
            if char == "\n":
                line_comment = False
            continue

        if block_comment:
            if char == "*" and nxt == "/":
                block_comment = False
            continue

        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            continue

        if char == "/" and nxt == "/":
            line_comment = True
            continue

        if char == "/" and nxt == "*":
            block_comment = True
            continue

        if char in ("'", '"', "`"):
            quote = char
            continue

        if char == "{":
            depth += 1

        elif char == "}":
            depth -= 1

            if depth == 0:
                return index + 1

    raise RuntimeError("Could not locate function ending.")


# =========================================================
# MAIN
# =========================================================

def main():

    if not JS_FILE.exists():
        raise FileNotFoundError(
            f"File not found: {JS_FILE.resolve()}"
        )

    source = JS_FILE.read_text(encoding="utf-8")

    marker_position = source.find(CHUNK_MARKER)

    if marker_position == -1:
        raise RuntimeError(
            "Chunk 7B marker not found. No changes made."
        )

    pattern = re.compile(
        r"function\s+initializePlanogramEvents\s*\(\s*\)\s*\{"
    )

    matches = list(
        pattern.finditer(source, marker_position)
    )

    if len(matches) != 1:
        raise RuntimeError(
            f"Expected one function after Chunk 7B; found {len(matches)}."
        )

    start = matches[0].start()
    opening = source.find("{", start)

    end = find_function_end(source, opening)

    updated = (
        source[:start]
        + NEW_FUNCTION
        + source[end:]
    )

    # Ensure the replacement does not contain the obsolete helper.
    if "reorderShelfProduct(" in NEW_FUNCTION:
        raise RuntimeError("Obsolete ordering helper detected.")

    # Create backup.
    backup = JS_FILE.with_suffix(".js.backup")

    counter = 1
    while backup.exists():
        backup = JS_FILE.with_suffix(
            f".js.backup.{counter}"
        )
        counter += 1

    shutil.copy2(JS_FILE, backup)

    JS_FILE.write_text(updated, encoding="utf-8")

    print("\nPlanogram events replaced successfully.")
    print(f"Updated: {JS_FILE}")
    print(f"Backup:  {backup}")


if __name__ == "__main__":
    main()

package com.clearnquest.core.ui.adaptive

enum class TabletWidthTier {
    COMPACT,
    MEDIUM,
    EXPANDED,
}

data class AdaptiveSpec(
    val widthTier: TabletWidthTier,
    val isLandscape: Boolean,
    val useTwoPaneWorkspace: Boolean,
    val gridColumns: Int,
)

fun classifyTabletWidth(widthDp: Int): TabletWidthTier =
    when {
        widthDp < 600 -> TabletWidthTier.COMPACT
        widthDp < 840 -> TabletWidthTier.MEDIUM
        else -> TabletWidthTier.EXPANDED
    }

fun computeAdaptiveSpec(widthDp: Int, heightDp: Int): AdaptiveSpec {
    val tier = classifyTabletWidth(widthDp)
    val isLandscape = widthDp > heightDp
    val useTwoPane = tier == TabletWidthTier.EXPANDED || (tier == TabletWidthTier.MEDIUM && isLandscape)
    val columns = when (tier) {
        TabletWidthTier.COMPACT -> 1
        TabletWidthTier.MEDIUM -> 2
        TabletWidthTier.EXPANDED -> 3
    }
    return AdaptiveSpec(
        widthTier = tier,
        isLandscape = isLandscape,
        useTwoPaneWorkspace = useTwoPane,
        gridColumns = columns,
    )
}


package com.clearnquest.core.ui.adaptive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdaptiveLayoutTest {
    @Test
    fun classifiesTabletWidthsAndOrientations() {
        val compactPortrait = computeAdaptiveSpec(widthDp = 412, heightDp = 915)
        assertEquals(TabletWidthTier.COMPACT, compactPortrait.widthTier)
        assertFalse(compactPortrait.useTwoPaneWorkspace)
        assertEquals(1, compactPortrait.gridColumns)

        val mediumPortrait = computeAdaptiveSpec(widthDp = 720, heightDp = 1120)
        assertEquals(TabletWidthTier.MEDIUM, mediumPortrait.widthTier)
        assertFalse(mediumPortrait.isLandscape)
        assertFalse(mediumPortrait.useTwoPaneWorkspace)
        assertEquals(2, mediumPortrait.gridColumns)

        val mediumLandscape = computeAdaptiveSpec(widthDp = 800, heightDp = 500)
        assertEquals(TabletWidthTier.MEDIUM, mediumLandscape.widthTier)
        assertTrue(mediumLandscape.isLandscape)
        assertTrue(mediumLandscape.useTwoPaneWorkspace)

        val expandedTablet = computeAdaptiveSpec(widthDp = 1280, heightDp = 800)
        assertEquals(TabletWidthTier.EXPANDED, expandedTablet.widthTier)
        assertTrue(expandedTablet.useTwoPaneWorkspace)
        assertEquals(3, expandedTablet.gridColumns)
    }
}


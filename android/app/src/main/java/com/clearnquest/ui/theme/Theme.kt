package com.clearnquest.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val IndigoPrimary = Color(0xFF4F46E5)
val IndigoSoft = Color(0xFFEEF2FF)
val EmeraldAccent = Color(0xFF10B981)
val EmeraldSoft = Color(0xFFECFDF5)
val AmberGold = Color(0xFFF59E0B)
val AmberSoft = Color(0xFFFFFBEB)
val CoralStreak = Color(0xFFF43F5E)
val CoralSoft = Color(0xFFFFF1F2)
val SkyAccent = Color(0xFF0EA5E9)
val SlateCanvas = Color(0xFFF3F6FC)
val CodeBg = Color(0xFF0F172A)
val CodeText = Color(0xFFE2E8F0)

private val CLearnColorScheme = lightColorScheme(
    primary = IndigoPrimary,
    onPrimary = Color.White,
    primaryContainer = IndigoSoft,
    onPrimaryContainer = Color(0xFF312E81),
    secondary = EmeraldAccent,
    onSecondary = Color.White,
    secondaryContainer = EmeraldSoft,
    onSecondaryContainer = Color(0xFF065F46),
    tertiary = AmberGold,
    tertiaryContainer = AmberSoft,
    background = SlateCanvas,
    surface = Color.White,
    surfaceVariant = Color(0xFFF1F5F9),
)

@Composable
fun CLearnQuestTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CLearnColorScheme,
        content = content,
    )
}


package com.example.myfirstappp.ui.screens

import android.content.res.Configuration
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.tooling.preview.Preview
import com.example.myfirstappp.data.Match
import com.example.myfirstappp.data.MatchEvent
import com.example.myfirstappp.data.Player
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.ui.theme.MyfirstApppTheme
import com.example.myfirstappp.viewmodel.MatchViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MatchScreen(
    viewModel: MatchViewModel,
    onFinishMatch: () -> Unit
) {
    val currentMatch by viewModel.currentMatch.collectAsState()

    var selectedPlayer by remember { mutableStateOf<Player?>(null) }
    var selectedTeamId by remember { mutableStateOf<String?>(null) }
    var teamToEditId by remember { mutableStateOf<String?>(null) }

    if (currentMatch == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Nenhuma partida em andamento")
        }
        return
    }

    val match = currentMatch!!

    val configuration = LocalConfiguration.current
    val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    val pitchColor = when (match.sport) {
        Sport.BASKETBALL -> Color(0xFFD68A59) // Madeira
        Sport.FUTSAL -> Color(0xFF0288D1) // Azul
        else -> Color(0xFF2E7D32) // Verde
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Partida em Andamento", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                actions = {
                    TextButton(onClick = {
                        viewModel.finishMatch()
                        onFinishMatch()
                    }) {
                        Text("Encerrar", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                    }
                }
            )
        }
    ) { paddingValues ->
        if (isLandscape) {
            // LAYOUT PAISAGEM (Dispositivo Deitado)
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
            ) {
                // Prancheta / Campo (Esquerda - 65% da largura)
                Box(
                    modifier = Modifier
                        .weight(0.65f)
                        .fillMaxHeight()
                        .padding(8.dp)
                        .clip(MaterialTheme.shapes.medium)
                        .background(pitchColor)
                        .padding(8.dp)
                ) {
                    SportsPitch(match.sport)
                    
                    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                        val wPx = constraints.maxWidth.toFloat()
                        val hPx = constraints.maxHeight.toFloat()

                        // Posicionar Time Visitante (Topo)
                        match.awayTeam.starters.forEachIndexed { index, player ->
                            val pos = getFormationPosition(index, isHome = false, formation = match.awayTeam.formation, sport = match.sport)
                            PlayerNode(
                                player = player,
                                teamColor = Color(match.awayTeam.color),
                                textColor = Color.White,
                                modifier = Modifier.centerAt(
                                    xPx = wPx * pos.first,
                                    yPx = hPx * pos.second
                                ),
                                onClick = {
                                    selectedPlayer = player
                                    selectedTeamId = match.awayTeam.id
                                }
                            )
                        }

                        // Posicionar Time da Casa (Baixo)
                        match.homeTeam.starters.forEachIndexed { index, player ->
                            val pos = getFormationPosition(index, isHome = true, formation = match.homeTeam.formation, sport = match.sport)
                            PlayerNode(
                                player = player,
                                teamColor = Color(match.homeTeam.color),
                                textColor = Color.White,
                                modifier = Modifier.centerAt(
                                    xPx = wPx * pos.first,
                                    yPx = hPx * pos.second
                                ),
                                onClick = {
                                    selectedPlayer = player
                                    selectedTeamId = match.homeTeam.id
                                }
                            )
                        }
                    }
                }

                // Placar + Timeline (Direita - 35% da largura)
                Column(
                    modifier = Modifier
                        .weight(0.35f)
                        .fillMaxHeight()
                        .padding(vertical = 8.dp, horizontal = 4.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CompactScoreBoard(match, onTeamClick = { teamToEditId = it })
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .clip(MaterialTheme.shapes.medium)
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                    ) {
                        LiveTimeline(events = match.events)
                    }
                }
            }
        } else {
            // LAYOUT RETRATO (Dispositivo Em Pé)
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
            ) {
                // Placar Compacto
                CompactScoreBoard(match, onTeamClick = { teamToEditId = it })

                // Timeline / Log (TOPO - 25% da altura)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(0.25f)
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                        .clip(MaterialTheme.shapes.medium)
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                ) {
                    LiveTimeline(events = match.events)
                }

                // Prancheta / Campo (EMBAIXO - 75% da altura)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(0.75f)
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                        .clip(MaterialTheme.shapes.medium)
                        .background(pitchColor)
                        .padding(8.dp)
                ) {
                    SportsPitch(match.sport)
                    
                    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                        val wPx = constraints.maxWidth.toFloat()
                        val hPx = constraints.maxHeight.toFloat()

                        // Posicionar Time Visitante (Topo)
                        match.awayTeam.starters.forEachIndexed { index, player ->
                            val pos = getFormationPosition(index, isHome = false, formation = match.awayTeam.formation, sport = match.sport)
                            PlayerNode(
                                player = player,
                                teamColor = Color(match.awayTeam.color),
                                textColor = Color.White,
                                modifier = Modifier.centerAt(
                                    xPx = wPx * pos.first,
                                    yPx = hPx * pos.second
                                ),
                                onClick = {
                                    selectedPlayer = player
                                    selectedTeamId = match.awayTeam.id
                                }
                            )
                        }

                        // Posicionar Time da Casa (Baixo)
                        match.homeTeam.starters.forEachIndexed { index, player ->
                            val pos = getFormationPosition(index, isHome = true, formation = match.homeTeam.formation, sport = match.sport)
                            PlayerNode(
                                player = player,
                                teamColor = Color(match.homeTeam.color),
                                textColor = Color.White,
                                modifier = Modifier.centerAt(
                                    xPx = wPx * pos.first,
                                    yPx = hPx * pos.second
                                ),
                                onClick = {
                                    selectedPlayer = player
                                    selectedTeamId = match.homeTeam.id
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    // Modal de Ações do Jogador
    if (selectedPlayer != null && selectedTeamId != null) {
        val team = if (match.homeTeam.id == selectedTeamId) match.homeTeam else match.awayTeam
        PlayerActionDialog(
            player = selectedPlayer!!,
            team = team,
            onDismiss = { selectedPlayer = null },
            onAction = { eventBuilder ->
                viewModel.addEvent(eventBuilder(selectedPlayer!!, selectedTeamId!!))
                selectedPlayer = null
            },
            onEdit = { newName, newNum ->
                viewModel.updatePlayer(selectedPlayer!!, newName, newNum)
                selectedPlayer = null
            },
            onSubstitute = { playerOut, playerIn ->
                viewModel.addEvent(MatchEvent.Substitution(playerOut, playerIn))
                selectedPlayer = null
            }
        )
    }

    if (teamToEditId != null) {
        val team = if (match.homeTeam.id == teamToEditId) match.homeTeam else match.awayTeam
        EditTeamDialog(
            team = team,
            sport = match.sport,
            onDismiss = { teamToEditId = null },
            onSave = { name, color, formation, logo ->
                viewModel.updateTeam(teamToEditId!!, name, color, formation, logo)
                teamToEditId = null
            }
        )
    }
}

@Composable
fun CompactScoreBoard(
    match: Match,
    onTeamClick: (String) -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp),
        shape = MaterialTheme.shapes.medium,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f).clickable { onTeamClick(match.homeTeam.id) }
            ) {
                Text(text = match.homeTeam.logo, fontSize = 18.sp)
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = match.homeTeam.name, 
                    style = MaterialTheme.typography.titleSmall, 
                    fontWeight = FontWeight.Bold,
                    color = Color(match.homeTeam.color)
                )
            }

            Text(
                text = "${match.homeScore} x ${match.awayScore}",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(horizontal = 8.dp)
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.End,
                modifier = Modifier.weight(1f).clickable { onTeamClick(match.awayTeam.id) }
            ) {
                Text(
                    text = match.awayTeam.name, 
                    style = MaterialTheme.typography.titleSmall, 
                    textAlign = TextAlign.End, 
                    fontWeight = FontWeight.Bold,
                    color = Color(match.awayTeam.color)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(text = match.awayTeam.logo, fontSize = 18.sp)
            }
        }
    }
}

@Composable
fun SportsPitch(sport: Sport) {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val stroke = Stroke(width = 2.dp.toPx())
        val white = Color.White.copy(alpha = 0.85f)

        // Bordas externas
        drawRect(color = white, style = stroke)

        // Linha central
        drawLine(
            color = white,
            start = Offset(0f, size.height / 2),
            end = Offset(size.width, size.height / 2),
            strokeWidth = stroke.width
        )

        // Círculo central
        drawCircle(
            color = white,
            radius = size.width * 0.15f,
            center = Offset(size.width / 2, size.height / 2),
            style = stroke
        )
        drawCircle(
            color = white,
            radius = 3.dp.toPx(),
            center = Offset(size.width / 2, size.height / 2)
        )

        when (sport) {
            Sport.FOOTBALL -> {
                // Área Visitante (Topo)
                drawRect(color = white, topLeft = Offset(size.width * 0.2f, 0f), size = Size(size.width * 0.6f, size.height * 0.15f), style = stroke)
                drawRect(color = white, topLeft = Offset(size.width * 0.35f, 0f), size = Size(size.width * 0.3f, size.height * 0.05f), style = stroke)

                // Área Casa (Baixo)
                drawRect(color = white, topLeft = Offset(size.width * 0.2f, size.height * 0.85f), size = Size(size.width * 0.6f, size.height * 0.15f), style = stroke)
                drawRect(color = white, topLeft = Offset(size.width * 0.35f, size.height * 0.95f), size = Size(size.width * 0.3f, size.height * 0.05f), style = stroke)
            }
            Sport.FUTSAL -> {
                // Área Visitante (Topo) - Semicírculo de Futsal
                drawArc(
                    color = white, startAngle = 0f, sweepAngle = 180f, useCenter = false,
                    topLeft = Offset(size.width * 0.15f, -size.height * 0.08f),
                    size = Size(size.width * 0.7f, size.height * 0.25f), style = stroke
                )
                // Área Casa (Baixo) - Semicírculo de Futsal
                drawArc(
                    color = white, startAngle = 180f, sweepAngle = 180f, useCenter = false,
                    topLeft = Offset(size.width * 0.15f, size.height * 0.83f),
                    size = Size(size.width * 0.7f, size.height * 0.25f), style = stroke
                )
            }
            Sport.BASKETBALL -> {
                // Garrafão Visitante (Topo)
                drawRect(color = white, topLeft = Offset(size.width * 0.3f, 0f), size = Size(size.width * 0.4f, size.height * 0.2f), style = stroke)
                drawArc(
                    color = white, startAngle = 0f, sweepAngle = 180f, useCenter = false,
                    topLeft = Offset(size.width * 0.05f, -size.height * 0.05f),
                    size = Size(size.width * 0.9f, size.height * 0.4f), style = stroke
                )

                // Garrafão Casa (Baixo)
                drawRect(color = white, topLeft = Offset(size.width * 0.3f, size.height * 0.8f), size = Size(size.width * 0.4f, size.height * 0.2f), style = stroke)
                drawArc(
                    color = white, startAngle = 180f, sweepAngle = 180f, useCenter = false,
                    topLeft = Offset(size.width * 0.05f, size.height * 0.65f),
                    size = Size(size.width * 0.9f, size.height * 0.4f), style = stroke
                )
            }
        }
    }
}

// Retorna (x, y) percentual baseado no índice num esquema e esporte
// GARANTE QUE OS JOGADORES DO VISITANTE NUNCA ULTRAPASSEM Y = 0.45f
// E OS DO TIME DA CASA NUNCA ULTRAPASSEM Y = 0.55f
fun getFormationPosition(index: Int, isHome: Boolean, formation: String, sport: Sport, totalPlayersCount: Int = 11): Pair<Float, Float> {
    val pos = when {
        totalPlayersCount == 3 -> when (index) {
            0 -> Pair(0.5f, 0.08f) // GK
            1 -> Pair(0.30f, 0.32f) // Jogador 1
            2 -> Pair(0.70f, 0.32f) // Jogador 2
            else -> Pair(0.5f, 0.25f)
        }
        totalPlayersCount == 4 -> when (index) {
            0 -> Pair(0.5f, 0.06f) // GK
            1 -> Pair(0.25f, 0.24f) // Defesa Esq
            2 -> Pair(0.75f, 0.24f) // Defesa Dir
            3 -> Pair(0.50f, 0.40f) // Ataque
            else -> Pair(0.5f, 0.25f)
        }
        totalPlayersCount == 7 -> when (index) {
            0 -> Pair(0.5f, 0.05f) // GK
            1 -> Pair(0.3f, 0.18f) // Defesa Esq
            2 -> Pair(0.7f, 0.18f) // Defesa Dir
            3 -> Pair(0.2f, 0.32f) // Meia Esq
            4 -> Pair(0.5f, 0.30f) // Meia Centro
            5 -> Pair(0.8f, 0.32f) // Meia Dir
            6 -> Pair(0.5f, 0.44f) // Atacante
            else -> Pair(0.5f, 0.25f)
        }
        sport == Sport.FUTSAL -> when (index) {
            0 -> Pair(0.5f, 0.04f) // Goleiro
            1 -> Pair(0.5f, 0.18f) // Fixo
            2 -> Pair(0.18f, 0.32f) // Ala Esq
            3 -> Pair(0.82f, 0.32f) // Ala Dir
            4 -> Pair(0.5f, 0.44f) // Pivô
            else -> Pair(0.5f, 0.25f)
        }
        sport == Sport.BASKETBALL -> when (index) {
            0 -> Pair(0.5f, 0.08f) // Pivô
            1 -> Pair(0.28f, 0.22f) // PF
            2 -> Pair(0.72f, 0.22f) // SF
            3 -> Pair(0.20f, 0.42f) // SG
            4 -> Pair(0.80f, 0.42f) // PG
            else -> Pair(0.5f, 0.25f)
        }
        else -> when (formation) {
            "4-2-3-1" -> when (index) {
                0 -> Pair(0.5f, 0.04f) // GK
                1 -> Pair(0.15f, 0.16f) // LD
                2 -> Pair(0.38f, 0.14f) // ZAG
                3 -> Pair(0.62f, 0.14f) // ZAG
                4 -> Pair(0.85f, 0.16f) // LE
                5 -> Pair(0.35f, 0.26f) // VOL
                6 -> Pair(0.65f, 0.26f) // VOL
                7 -> Pair(0.20f, 0.36f) // MD
                8 -> Pair(0.50f, 0.35f) // MC
                9 -> Pair(0.80f, 0.36f) // ME
                10 -> Pair(0.50f, 0.44f) // CA
                else -> Pair(0f, 0f)
            }
            "4-4-2" -> when (index) {
                0 -> Pair(0.5f, 0.04f) // GK
                1 -> Pair(0.15f, 0.18f) // LD
                2 -> Pair(0.38f, 0.16f) // ZAG
                3 -> Pair(0.62f, 0.16f) // ZAG
                4 -> Pair(0.85f, 0.18f) // LE
                5 -> Pair(0.15f, 0.32f) // MD
                6 -> Pair(0.38f, 0.30f) // MC
                7 -> Pair(0.62f, 0.30f) // MC
                8 -> Pair(0.85f, 0.32f) // ME
                9 -> Pair(0.35f, 0.44f) // ATA
                10 -> Pair(0.65f, 0.44f) // ATA
                else -> Pair(0f, 0f)
            }
            "3-4-2-1", "3-4-3" -> when (index) {
                0 -> Pair(0.5f, 0.04f) // GK
                1 -> Pair(0.25f, 0.15f) // ZAG
                2 -> Pair(0.50f, 0.13f) // ZAG
                3 -> Pair(0.75f, 0.15f) // ZAG
                4 -> Pair(0.12f, 0.28f) // ALA D
                5 -> Pair(0.38f, 0.27f) // MC
                6 -> Pair(0.62f, 0.27f) // MC
                7 -> Pair(0.88f, 0.28f) // ALA E
                8 -> Pair(0.28f, 0.38f) // MEIA/PONTA
                9 -> Pair(0.72f, 0.38f) // MEIA/PONTA
                10 -> Pair(0.50f, 0.44f) // CA
                else -> Pair(0f, 0f)
            }
            "3-5-2", "5-3-2" -> when (index) {
                0 -> Pair(0.5f, 0.04f) // GK
                1 -> Pair(0.25f, 0.16f) // ZAG
                2 -> Pair(0.50f, 0.14f) // ZAG
                3 -> Pair(0.75f, 0.16f) // ZAG
                4 -> Pair(0.10f, 0.30f) // ALA D
                5 -> Pair(0.32f, 0.28f) // VOL
                6 -> Pair(0.50f, 0.33f) // MEIA
                7 -> Pair(0.68f, 0.28f) // VOL
                8 -> Pair(0.90f, 0.30f) // ALA E
                9 -> Pair(0.35f, 0.44f) // ATA
                10 -> Pair(0.65f, 0.44f) // ATA
                else -> Pair(0f, 0f)
            }
            else -> when (index) { // 4-3-3 Default
                0 -> Pair(0.5f, 0.04f) // GK
                1 -> Pair(0.15f, 0.18f) // LD
                2 -> Pair(0.38f, 0.16f) // ZAG
                3 -> Pair(0.62f, 0.16f) // ZAG
                4 -> Pair(0.85f, 0.18f) // LE
                5 -> Pair(0.25f, 0.30f) // MC
                6 -> Pair(0.5f, 0.28f)  // VOL
                7 -> Pair(0.75f, 0.30f) // MC
                8 -> Pair(0.2f, 0.44f)  // PE
                9 -> Pair(0.5f, 0.45f)  // CA
                10 -> Pair(0.8f, 0.44f) // PD
                else -> Pair(0f, 0f)
            }
        }
    }
    return if (isHome) Pair(pos.first, 1f - pos.second) else pos
}

fun Modifier.centerAt(xPx: Float, yPx: Float): Modifier = this.layout { measurable, constraints ->
    val placeable = measurable.measure(constraints.copy(minWidth = 0, minHeight = 0))
    layout(placeable.width, placeable.height) {
        placeable.placeRelative(
            x = (xPx - placeable.width / 2f).toInt(),
            y = (yPx - placeable.height / 2f).toInt()
        )
    }
}

@Composable
fun WoodenBench(
    teamName: String,
    substitutes: List<Player>,
    teamColor: Color,
    onSubClick: (Player) -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.small,
        colors = CardDefaults.cardColors(containerColor = Color(0xFF8B4513)), // Cor Madeira (SaddleBrown)
        border = BorderStroke(1.5.dp, Color(0xFF5C2C0C))
    ) {
        Column(modifier = Modifier.padding(4.dp)) {
            Text(
                text = "🪵 BANCO - $teamName",
                style = MaterialTheme.typography.labelSmall,
                color = Color(0xFFF5DEB3), // Madeira clara
                fontWeight = FontWeight.Bold,
                fontSize = 9.sp,
                modifier = Modifier.padding(horizontal = 4.dp)
            )

            if (substitutes.isEmpty()) {
                Text(
                    text = "Sem reservas",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFD2B48C),
                    fontSize = 9.sp,
                    modifier = Modifier.padding(horizontal = 4.dp)
                )
            } else {
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                ) {
                    items(substitutes) { sub ->
                        val firstName = sub.name.trim().split(" ", "-", "/").firstOrNull { it.isNotBlank() } ?: sub.name
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .clickable { onSubClick(sub) }
                                .padding(2.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(20.dp)
                                    .clip(CircleShape)
                                    .background(teamColor)
                                    .border(1.dp, Color.White, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "${sub.number}",
                                    color = Color.White,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Text(
                                text = firstName,
                                color = Color(0xFFFFF8DC),
                                fontSize = 8.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PlayerNode(
    player: Player,
    teamColor: Color,
    textColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(if (player.hasRedCard) Color(0xFFD32F2F) else teamColor)
                .border(
                    width = if (player.hasYellowCard || player.hasRedCard) 3.dp else 2.dp,
                    color = when {
                        player.hasRedCard -> Color.Red
                        player.hasYellowCard -> Color(0xFFFFD700)
                        else -> Color.Black.copy(alpha = 0.3f)
                    },
                    shape = CircleShape
                )
                .clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "${player.number}",
                color = textColor,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold
            )
        }

        // Pega APENAS o primeiro nome do jogador
        val firstName = player.name.trim()
            .split(" ", "-", "/")
            .firstOrNull { it.isNotBlank() }
            ?.lowercase()
            ?.replaceFirstChar { it.uppercase() }
            ?: player.name

        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.85f), MaterialTheme.shapes.extraSmall)
                .padding(horizontal = 4.dp, vertical = 2.dp)
        ) {
            AnimatedVisibility(
                visible = player.notifications.isNotEmpty(),
                enter = scaleIn(animationSpec = spring(stiffness = Spring.StiffnessMediumLow))
            ) {
                Text(
                    text = player.notifications,
                    fontSize = 11.sp,
                    modifier = Modifier.padding(end = 2.dp)
                )
            }
            Text(
                text = firstName,
                color = MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                fontWeight = FontWeight.Bold,
                maxLines = 1
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayerActionDialog(
    player: Player,
    team: com.example.myfirstappp.data.Team,
    onDismiss: () -> Unit,
    onAction: ((Player, String) -> MatchEvent) -> Unit,
    onEdit: (String, Int) -> Unit,
    onSubstitute: (Player, Player) -> Unit
) {
    var isEditing by remember { mutableStateOf(false) }
    var isSubstituting by remember { mutableStateOf(false) }
    var editName by remember { mutableStateOf(player.name) }
    var editNum by remember { mutableStateOf(player.number.toString()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { 
            Text(
                when {
                    isEditing -> "Editar Jogador"
                    isSubstituting -> "Substituir ${player.name}"
                    else -> "Ações para ${player.name}"
                }
            )
        },
        text = {
            when {
                isEditing -> {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = editName, onValueChange = { editName = it }, label = { Text("Nome") })
                        OutlinedTextField(value = editNum, onValueChange = { editNum = it }, label = { Text("Número") })
                    }
                }
                isSubstituting -> {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Escolha quem vai ENTRAR do banco:", style = MaterialTheme.typography.labelMedium)
                        if (team.substitutes.isEmpty()) {
                            Text("Nenhum jogador no banco de reservas.", style = MaterialTheme.typography.bodySmall)
                        } else {
                            LazyColumn(modifier = Modifier.height(150.dp)) {
                                items(team.substitutes) { sub ->
                                    Button(
                                        onClick = { onSubstitute(player, sub) },
                                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                                    ) {
                                        Text("Entra: ${sub.number} - ${sub.name}")
                                    }
                                }
                            }
                        }
                    }
                }
                else -> {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Button(
                                onClick = { isEditing = true },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                            ) { Text("✏️ Editar") }

                            Button(
                                onClick = { isSubstituting = true },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.tertiary)
                            ) { Text("🔄 Substituir") }
                        }

                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

                        Button(
                            onClick = { onAction { p, tid -> MatchEvent.Goal(p, tid) } },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4CAF50))
                        ) { Text("Gol") }

                        Button(
                            onClick = { onAction { p, _ -> MatchEvent.Foul(p) } },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Falta") }

                        Button(
                            onClick = { onAction { p, _ -> MatchEvent.Penalty(p) } },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Pênalti Cometido") }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Button(
                                onClick = { onAction { p, _ -> MatchEvent.YellowCard(p) } },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFFC107), contentColor = Color.Black)
                            ) { Text("Amarelo") }

                            Button(
                                onClick = { onAction { p, _ -> MatchEvent.RedCard(p) } },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                            ) { Text("Vermelho") }
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (isEditing) {
                TextButton(onClick = { 
                    val num = editNum.toIntOrNull() ?: player.number
                    onEdit(editName, num) 
                }) {
                    Text("Salvar Edição")
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(if (isEditing || isSubstituting) "Voltar" else "Cancelar")
            }
        }
    )
}

@Composable
fun LiveTimeline(events: List<MatchEvent>) {
    Column(modifier = Modifier.fillMaxSize().padding(8.dp)) {
        if (events.isEmpty()) {
            Text("Aguardando...", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(events.reversed()) { event ->
                    val (icon, desc) = when (event) {
                        is MatchEvent.Goal -> "⚽" to "Gol: ${event.player.name}"
                        is MatchEvent.YellowCard -> "🟨" to "Amarelo: ${event.player.name}"
                        is MatchEvent.RedCard -> "🟥" to "Vermelho: ${event.player.name}"
                        is MatchEvent.Foul -> "🛑" to "Falta: ${event.player.name}"
                        is MatchEvent.Penalty -> "🎯" to "Pênalti: ${event.player.name}"
                        is MatchEvent.Substitution -> "🔄" to "Sai ${event.playerOut.name}"
                    }
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = MaterialTheme.shapes.small
                    ) {
                        Row(modifier = Modifier.padding(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(text = icon, fontSize = 12.sp)
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(text = desc, style = MaterialTheme.typography.bodySmall, maxLines = 2)
                        }
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
fun FootballPitchPreview() {
    MyfirstApppTheme {
        Box(modifier = Modifier.size(300.dp, 400.dp).background(Color(0xFF2E7D32)).padding(16.dp)) {
            SportsPitch(Sport.FOOTBALL)
        }
    }
}

@Preview(showBackground = true)
@Composable
fun FutsalPitchPreview() {
    MyfirstApppTheme {
        Box(modifier = Modifier.size(300.dp, 400.dp).background(Color(0xFF0288D1)).padding(16.dp)) {
            SportsPitch(Sport.FUTSAL)
        }
    }
}

@Preview(showBackground = true)
@Composable
fun BasketballPitchPreview() {
    MyfirstApppTheme {
        Box(modifier = Modifier.size(300.dp, 400.dp).background(Color(0xFFD68A59)).padding(16.dp)) {
            SportsPitch(Sport.BASKETBALL)
        }
    }
}

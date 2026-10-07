package com.example.myfirstappp.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.myfirstappp.data.Player
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.viewmodel.MatchViewModel
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

enum class BoardTool { MOVE_PIECES, PENCIL, ARROW, LINE, ERASER }

data class TacticalPath(
    val points: List<Offset>,
    val color: Color,
    val strokeWidth: Float = 6f,
    val isArrow: Boolean = false,
    val isLine: Boolean = false
)

data class MovablePiece(
    val id: String,
    val name: String,
    val number: Int,
    val isHome: Boolean,
    var xPercent: Float,
    var yPercent: Float
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TacticalBoardScreen(
    viewModel: MatchViewModel
) {
    val currentMatch by viewModel.currentMatch.collectAsState()
    var selectedSport by remember { mutableStateOf(currentMatch?.sport ?: Sport.FOOTBALL) }

    var activeTool by remember { mutableStateOf(BoardTool.MOVE_PIECES) }
    var activeColor by remember { mutableStateOf(Color(0xFFFFD700)) } // Amarelo Dourado Padrão

    var paths by remember { mutableStateOf(listOf<TacticalPath>()) }
    var currentPoints by remember { mutableStateOf(listOf<Offset>()) }

    var homeFormation by remember { mutableStateOf("4-3-3") }
    var awayFormation by remember { mutableStateOf("4-3-3") }

    // Inicializar peças dos jogadores
    var pieces by remember(selectedSport, homeFormation, awayFormation) {
        val startersCount = if (selectedSport == Sport.FOOTBALL) 11 else 5
        val list = mutableListOf<MovablePiece>()

        // Time Visitante (Topo)
        for (i in 0 until startersCount) {
            val pos = getFormationPosition(i, isHome = false, formation = awayFormation, sport = selectedSport)
            list.add(
                MovablePiece(
                    id = "away_$i",
                    name = "V${i + 1}",
                    number = i + 1,
                    isHome = false,
                    xPercent = pos.first,
                    yPercent = pos.second
                )
            )
        }

        // Time da Casa (Baixo)
        for (i in 0 until startersCount) {
            val pos = getFormationPosition(i, isHome = true, formation = homeFormation, sport = selectedSport)
            list.add(
                MovablePiece(
                    id = "home_$i",
                    name = "C${i + 1}",
                    number = i + 1,
                    isHome = true,
                    xPercent = pos.first,
                    yPercent = pos.second
                )
            )
        }

        mutableStateOf(list)
    }

    val pitchColor = when (selectedSport) {
        Sport.BASKETBALL -> Color(0xFFD68A59) // Madeira
        Sport.FUTSAL -> Color(0xFF0288D1) // Azul
        else -> Color(0xFF2E7D32) // Verde
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("📋 Lousa Tática", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                actions = {
                    IconButton(onClick = { paths = emptyList() }) {
                        Icon(Icons.Default.Delete, contentDescription = "Limpar Desenhos", tint = MaterialTheme.colorScheme.error)
                    }
                    IconButton(onClick = {
                        // Resetar posições
                        val startersCount = if (selectedSport == Sport.FOOTBALL) 11 else 5
                        val newList = mutableListOf<MovablePiece>()
                        for (i in 0 until startersCount) {
                            val pos = getFormationPosition(i, isHome = false, formation = awayFormation, sport = selectedSport)
                            newList.add(MovablePiece("away_$i", "V${i + 1}", i + 1, false, pos.first, pos.second))
                        }
                        for (i in 0 until startersCount) {
                            val pos = getFormationPosition(i, isHome = true, formation = homeFormation, sport = selectedSport)
                            newList.add(MovablePiece("home_$i", "C${i + 1}", i + 1, true, pos.first, pos.second))
                        }
                        pieces = newList
                    }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Resetar Formação")
                    }
                }
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(horizontal = 8.dp)
        ) {
            // Barra de Ferramentas Estilo Excalidraw
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Botões de Ferramentas
                        IconButton(
                            onClick = { activeTool = BoardTool.MOVE_PIECES },
                            colors = if (activeTool == BoardTool.MOVE_PIECES) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.TouchApp, contentDescription = "Mover Jogadores")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.PENCIL },
                            colors = if (activeTool == BoardTool.PENCIL) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.Edit, contentDescription = "Lápis / Riscador")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.ARROW },
                            colors = if (activeTool == BoardTool.ARROW) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.TrendingFlat, contentDescription = "Seta Tática")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.LINE },
                            colors = if (activeTool == BoardTool.LINE) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.ShowChart, contentDescription = "Linha")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.ERASER },
                            colors = if (activeTool == BoardTool.ERASER) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.AutoFixNormal, contentDescription = "Borracha")
                        }
                    }

                    // Paleta de Cores
                    if (activeTool != BoardTool.MOVE_PIECES && activeTool != BoardTool.ERASER) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            val colorsList = listOf(
                                Color(0xFFFFD700), // Amarelo
                                Color(0xFFFF3B30), // Vermelho
                                Color.White,       // Branco
                                Color(0xFF007AFF), // Azul
                                Color(0xFF34C759), // Verde
                                Color.Black        // Preto
                            )

                            colorsList.forEach { color ->
                                Box(
                                    modifier = Modifier
                                        .size(28.dp)
                                        .padding(2.dp)
                                        .clip(CircleShape)
                                        .background(color)
                                        .border(
                                            width = if (activeColor == color) 3.dp else 1.dp,
                                            color = if (activeColor == color) MaterialTheme.colorScheme.primary else Color.Gray,
                                            shape = CircleShape
                                        )
                                        .clickable { activeColor = color }
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                            }
                        }
                    }
                }
            }

            // Quadro do Campo com Interatividade (Desenho + Arraste de Peças)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pitchColor)
                    .padding(8.dp)
            ) {
                SportsPitch(selectedSport)

                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxSize()
                        .pointerInput(activeTool, activeColor) {
                            if (activeTool != BoardTool.MOVE_PIECES) {
                                detectDragGestures(
                                    onDragStart = { offset ->
                                        currentPoints = listOf(offset)
                                    },
                                    onDrag = { change, dragAmount ->
                                        change.consume()
                                        currentPoints = currentPoints + change.position
                                    },
                                    onDragEnd = {
                                        if (currentPoints.isNotEmpty()) {
                                            if (activeTool == BoardTool.ERASER) {
                                                // Borracha apaga caminhos próximos
                                                paths = paths.filterNot { path ->
                                                    path.points.any { p ->
                                                        currentPoints.any { cp -> (p - cp).getDistance() < 40f }
                                                    }
                                                }
                                            } else {
                                                paths = paths + TacticalPath(
                                                    points = currentPoints,
                                                    color = activeColor,
                                                    strokeWidth = 8f,
                                                    isArrow = activeTool == BoardTool.ARROW,
                                                    isLine = activeTool == BoardTool.LINE
                                                )
                                            }
                                        }
                                        currentPoints = emptyList()
                                    }
                                )
                            }
                        }
                ) {
                    val wPx = constraints.maxWidth.toFloat()
                    val hPx = constraints.maxHeight.toFloat()

                    // Desenho de Linhas e Caminhos na Lousa
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        // Traços Salvos
                        paths.forEach { pathData ->
                            drawTacticalPath(pathData)
                        }

                        // Traço em Andamento
                        if (currentPoints.isNotEmpty()) {
                            if (activeTool == BoardTool.ERASER) {
                                currentPoints.forEach { point ->
                                    drawCircle(Color.Red.copy(alpha = 0.5f), radius = 25f, center = point)
                                }
                            } else {
                                drawTacticalPath(
                                    TacticalPath(
                                        points = currentPoints,
                                        color = activeColor,
                                        strokeWidth = 8f,
                                        isArrow = activeTool == BoardTool.ARROW,
                                        isLine = activeTool == BoardTool.LINE
                                    )
                                )
                            }
                        }
                    }

                    // Rendenderizar Peças dos Jogadores (Móveis)
                    pieces.forEachIndexed { index, piece ->
                        val teamColor = if (piece.isHome) Color(0xFF0A84FF) else Color(0xFFFF453A)

                        Box(
                            modifier = Modifier
                                .centerAt(xPx = wPx * piece.xPercent, yPx = hPx * piece.yPercent)
                                .size(36.dp)
                                .clip(CircleShape)
                                .background(teamColor)
                                .border(2.dp, Color.White, CircleShape)
                                .pointerInput(activeTool) {
                                    if (activeTool == BoardTool.MOVE_PIECES) {
                                        detectDragGestures { change, dragAmount ->
                                            change.consume()
                                            val newX = (piece.xPercent * wPx + dragAmount.x).coerceIn(10f, wPx - 10f) / wPx
                                            val newY = (piece.yPercent * hPx + dragAmount.y).coerceIn(10f, hPx - 10f) / hPx

                                            pieces = pieces.mapIndexed { i, p ->
                                                if (i == index) p.copy(xPercent = newX, yPercent = newY) else p
                                            }
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "${piece.number}",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(4.dp))
        }
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawTacticalPath(pathData: TacticalPath) {
    if (pathData.points.size < 2) return

    val stroke = Stroke(
        width = pathData.strokeWidth,
        cap = StrokeCap.Round,
        join = StrokeJoin.Round
    )

    if (pathData.isArrow || pathData.isLine) {
        val start = pathData.points.first()
        val end = pathData.points.last()

        drawLine(
            color = pathData.color,
            start = start,
            end = end,
            strokeWidth = pathData.strokeWidth,
            cap = StrokeCap.Round
        )

        if (pathData.isArrow) {
            // Desenhar ponta de seta na extremidade final
            val angle = atan2((end.y - start.y).toDouble(), (end.x - start.x).toDouble())
            val arrowLength = 30f
            val arrowAngle = Math.toRadians(30.0)

            val arrowP1 = Offset(
                (end.x - arrowLength * cos(angle - arrowAngle)).toFloat(),
                (end.y - arrowLength * sin(angle - arrowAngle)).toFloat()
            )
            val arrowP2 = Offset(
                (end.x - arrowLength * cos(angle + arrowAngle)).toFloat(),
                (end.y - arrowLength * sin(angle + arrowAngle)).toFloat()
            )

            drawLine(color = pathData.color, start = end, end = arrowP1, strokeWidth = pathData.strokeWidth, cap = StrokeCap.Round)
            drawLine(color = pathData.color, start = end, end = arrowP2, strokeWidth = pathData.strokeWidth, cap = StrokeCap.Round)
        }
    } else {
        // Lápis / Curva Livre
        val path = Path().apply {
            moveTo(pathData.points.first().x, pathData.points.first().y)
            for (i in 1 until pathData.points.size) {
                lineTo(pathData.points[i].x, pathData.points[i].y)
            }
        }
        drawPath(path = path, color = pathData.color, style = stroke)
    }
}

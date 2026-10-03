package com.example.myfirstappp.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.data.Team

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditTeamDialog(
    team: Team,
    sport: Sport = Sport.FOOTBALL,
    onDismiss: () -> Unit,
    onSave: (String, Long, String, String) -> Unit
) {
    var name by remember { mutableStateOf(team.name) }
    var color by remember { mutableStateOf(team.color) }
    var formation by remember { mutableStateOf(team.formation) }
    var logo by remember { mutableStateOf(team.logo) }
    var expanded by remember { mutableStateOf(false) }

    val colors = listOf(
        0xFF007AFF, 0xFFFF3B30, 0xFF34C759, 0xFFFFCC00, 
        0xFFFF9500, 0xFF5856D6, 0xFF000000, 0xFFFFFFFF
    )
    val logos = listOf("🛡️", "⚽", "🏀", "🦅", "🦁", "⚡", "👑", "🎯", "🚀", "🔥", "🏆", "🦈", "🐉", "🐺")
    val formations = when (sport) {
        Sport.FOOTBALL -> listOf("4-3-3", "4-4-2", "3-5-2", "3-4-3", "4-2-3-1")
        Sport.FUTSAL -> listOf("1-2-1", "2-2", "3-1", "4-0")
        Sport.BASKETBALL -> listOf("Padrão", "2-1-2", "1-2-2", "1-3-1")
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Editar Time") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nome do Time") },
                    singleLine = true
                )

                Text("Logo / Escudo do Time", style = MaterialTheme.typography.labelMedium)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                ) {
                    logos.take(7).forEach { l ->
                        Box(
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(if (logo == l) MaterialTheme.colorScheme.primaryContainer else Color.Transparent)
                                .border(
                                    width = if (logo == l) 2.dp else 1.dp,
                                    color = if (logo == l) MaterialTheme.colorScheme.primary else Color.Gray,
                                    shape = CircleShape
                                )
                                .clickable { logo = l },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(l)
                        }
                    }
                }

                Text("Cor da Camisa", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    colors.forEach { c ->
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(Color(c))
                                .border(
                                    width = if (color == c) 2.dp else 1.dp,
                                    color = if (color == c) MaterialTheme.colorScheme.primary else Color.Gray,
                                    shape = CircleShape
                                )
                                .clickable { color = c }
                        )
                    }
                }

                ExposedDropdownMenuBox(
                    expanded = expanded,
                    onExpandedChange = { expanded = !expanded }
                ) {
                    OutlinedTextField(
                        value = formation,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Formação") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                        modifier = Modifier.menuAnchor()
                    )
                    ExposedDropdownMenu(
                        expanded = expanded,
                        onDismissRequest = { expanded = false }
                    ) {
                        formations.forEach { f ->
                            DropdownMenuItem(
                                text = { Text(f) },
                                onClick = {
                                    formation = f
                                    expanded = false
                                }
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(name, color, formation, logo) }) {
                Text("Salvar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

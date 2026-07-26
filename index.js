require("dotenv").config();
const express = require("express");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET
const cors = require("cors");
const pool = require("./db");
const app = express();
const PORT = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());

app.post("/api/login", async (req, res) => {
  const { correo, password, contrasena } = req.body;
  const passIngresada = contrasena || password;

  try {
    // 1. Buscar el usuario
    const resultado = await pool.query("SELECT * FROM usuarios WHERE correo = $1", [correo]);
    if (resultado.rows.length === 0) {
      return res.status(400).json({ success: false, message: "Usuario no encontrado." });
    }

    const usuario = resultado.rows[0];

    // 2. COMPARAR CONTRASEÑA ENCRIPTADA 🔐
    const passwordCorrecta = await bcrypt.compare(passIngresada, usuario.contrasena);
    if (!passwordCorrecta) {
      return res.status(400).json({ success: false, message: "Contraseña incorrecta." });
    }

    // 3. GENERAR TOKEN 🎟️
    const token = jwt.sign(
      { id: usuario.id, correo: usuario.correo },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    return res.json({
      success: true,
      message: "Inicio de sesión exitoso",
      usuario: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo },
      token: token
    });

  } catch (error) {
    console.error("Error en login:", error);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
});

app.post("/api/registro", async (req, res) => {
  const { nombre, correo, password, contrasena, telefono } = req.body;
  const passParaGuardar = contrasena || password;

  try {
    // 1. Validar si ya existe el correo
    const existe = await pool.query("SELECT * FROM usuarios WHERE correo = $1", [correo]);
    if (existe.rows.length > 0) {
      return res.status(400).json({ success: false, message: "Este correo ya está registrado." });
    }

    // 2. ENCRIPTAR LA CONTRASEÑA 🔐
    const salt = await bcrypt.genSalt(10);
    const passwordEncriptada = await bcrypt.hash(passParaGuardar, salt);

    // 3. Guardar en la Base de Datos con la contraseña encriptada
    const nuevoUsuario = await pool.query(
      "INSERT INTO usuarios (nombre, correo, contrasena) VALUES ($1, $2, $3) RETURNING id, nombre, correo",
      [nombre, correo, passwordEncriptada]
    );

    const usuarioCreado = nuevoUsuario.rows[0];

    // 4. GENERAR EL TOKEN JWT 🎟️ (Válido por 7 días)
    const token = jwt.sign(
      { id: usuarioCreado.id, correo: usuarioCreado.correo },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    // 5. Responder con el usuario Y el token
    return res.json({
      success: true,
      message: "Usuario registrado con éxito",
      usuario: usuarioCreado,
      token: token // <--- Enviamos el token al frontend
    });

  } catch (error) {
    console.error("Error en registro:", error);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Backend corriendo en el puerto ${PORT}`);
});

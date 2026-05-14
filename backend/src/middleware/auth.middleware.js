const jwt = require("jsonwebtoken");

const JWT_SECRET =
    process.env.JWT_SECRET || "caja_registradora_secret_2026";

function authRequired(req, res, next) {
    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "No autorizado",
        });
    }

    const token = authHeader.slice(7);

try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
} catch {
    return res.status(401).json({
        error: "Token inválido o expirado",
        });
    }
}

function adminRequired(req, res, next) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            error: "Acceso solo para administradores",
        });
    }

next();
}

module.exports = {
    authRequired,
    adminRequired,
};
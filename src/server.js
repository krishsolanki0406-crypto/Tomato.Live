
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");

const connectDB = require("./config/db");
const initializeSocket = require("./socket");
const errorHandler = require("./middleware/errorHandler");

const authRoutes = require("./routes/authRoutes");
const riderRoutes = require("./routes/riderRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");

const app = express();
const server = http.createServer(app);

app.use(helmet());

app.use(
    cors({
        origin: process.env.CLIENT_ORIGIN,
        credentials: true
    })
);

app.use(
    express.json({
        verify: (req, res, buffer) => {
            req.rawBody = Buffer.from(buffer);
        }
    })
);

app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Welcome to Tomato Live Backend"
    });
});

app.get("/health", (req, res) => {
    res.json({
        success: true,
        status: "Server is running"
    });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/riders", riderRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);

// Error handling
app.use(errorHandler);

// Socket.IO
const io = initializeSocket(server);
app.set("io", io);

// Start server
const PORT = process.env.PORT || 3008;

const startServer = async () => {
    try {
        await connectDB();

        server.listen(PORT, () => {
            console.log(`Tomato Live server running on port ${PORT}`);
            console.log(`Local URL: http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();

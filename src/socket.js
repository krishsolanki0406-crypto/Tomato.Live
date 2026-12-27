
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Order = require("./models/Order");
const Rider = require("./models/Rider");

const initializeSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_ORIGIN,
            methods: ["GET", "POST"]
        }
    });

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET
            );

            const user = await User.findById(decoded.id)
                .select("-password");

            if (!user || !user.isActive) {
                return next(new Error("Invalid user"));
            }

            socket.user = user;
            next();
        } catch (error) {
            next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", (socket) => {
        console.log(`User connected: ${socket.user._id}`);

        socket.on("order:join", async (orderId, callback) => {
            try {
                const order = await Order.findById(orderId);

                if (!order) {
                    return callback?.({
                        success: false,
                        message: "Order not found"
                    });
                }

                let allowed =
                    socket.user.role === "admin" ||
                    order.customer.toString() ===
                        socket.user._id.toString() ||
                    order.restaurant.toString() ===
                        socket.user._id.toString();

                if (
                    !allowed &&
                    socket.user.role === "rider" &&
                    order.assignedRider
                ) {
                    const rider = await Rider.findOne({
                        user: socket.user._id
                    });

                    allowed =
                        rider &&
                        order.assignedRider.toString() ===
                            rider._id.toString();
                }

                if (!allowed) {
                    return callback?.({
                        success: false,
                        message: "Access denied"
                    });
                }

                socket.join(`order:${orderId}`);

                callback?.({
                    success: true,
                    message: "Joined order tracking room"
                });
            } catch (error) {
                callback?.({
                    success: false,
                    message: "Unable to join tracking room"
                });
            }
        });

        socket.on("disconnect", () => {
            console.log(`User disconnected: ${socket.user._id}`);
        });
    });

    return io;
};

module.exports = initializeSocket;
